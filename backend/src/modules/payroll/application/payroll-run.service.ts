import { BadRequestException, ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { PayrollRun, Prisma } from '../../../generated/prisma/client';
import { daysInMonth, fiscalYearOf, fullName, monthRange, PrismaService, RequestContext, SequenceService, sumBy, todayIn, orNotFound } from '../../../shared';
import { AttendanceFacade } from '../../attendance';
import { AuditService } from '../../audit';
import { EmployeesFacade } from '../../employees';
import { ExpensesFacade } from '../../expenses';
import { LeaveFacade } from '../../leave';
import { OrganizationFacade } from '../../organization';
import { computeLop } from '../domain/lop';
import { computePayslip, monthsRemainingInFy } from '../domain/payslip-calculator';
import { PayrollEvents, type PayrollRunEvent } from '../events';
import { CompensationService } from './compensation.service';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export interface ProcessWarning {
  employeeId: string;
  code: string;
  name: string;
  message: string;
}

interface PayrollPerson { id: string; code: string; firstName: string; lastName: string; bankAccount: string | null; ifsc: string | null; pan: string | null }

/** Things HR should fix; only a missing salary keeps someone out of the run. */
function payrollWarnings(e: PayrollPerson, hasSalary: boolean): ProcessWarning[] {
  const warn = (message: string) => ({ employeeId: e.id, code: e.code, name: fullName(e), message });
  if (!hasSalary) return [warn('No salary structure — excluded from this run')];
  return [
    ...(e.bankAccount && e.ifsc ? [] : [warn('Bank details missing — add them before disbursal')]),
    ...(e.pan ? [] : [warn('PAN missing — TDS should be deducted at 20% under section 206AA')]),
  ];
}

const YTD_FIELDS = ['gross', 'basic', 'hra', 'pfEmployee', 'professionalTax', 'tds'] as const;
type YearToDate = Record<(typeof YTD_FIELDS)[number], number>;

const yearToDate = (sums?: Partial<Record<keyof YearToDate, number | null>>) =>
  Object.fromEntries(YTD_FIELDS.map((field) => [field, sums?.[field] ?? 0])) as YearToDate;

/** How far back a payroll run may be created. */
const MAX_MONTHS_BACK = 24;

/**
 * Payroll run lifecycle:
 *   DRAFT ──process──▶ PROCESSED ──approve (CEO/CFO)──▶ APPROVED ──disburse (HR)──▶ DISBURSED
 * A run can be re-processed until approved, and deleted until disbursed.
 * Maker-checker: the person who processed a run cannot also approve it.
 */
@Injectable()
export class PayrollRunService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContext,
    private readonly sequences: SequenceService,
    private readonly compensation: CompensationService,
    private readonly employees: EmployeesFacade,
    private readonly attendance: AttendanceFacade,
    private readonly leave: LeaveFacade,
    private readonly expenses: ExpensesFacade,
    private readonly org: OrganizationFacade,
    private readonly audit: AuditService,
    private readonly events: EventEmitter2,
  ) {}

  list() {
    return this.prisma.db.payrollRun.findMany({ orderBy: [{ year: 'desc' }, { month: 'desc' }] });
  }

  async get(id: string) {
    const run = orNotFound(await this.prisma.db.payrollRun.findUnique({
      where: { id },
      include: {
        payslips: {
          include: { employee: { select: { code: true, firstName: true, lastName: true, department: { select: { name: true } }, designation: { select: { name: true } } } } },
          orderBy: { employee: { code: 'asc' } },
        },
      },
    }), 'Payroll run');
    return { ...run, label: `${MONTHS[run.month - 1]} ${run.year}` };
  }

  async create(year: number, month: number) {
    const companyId = this.ctx.companyId;
    const policy = await this.org.policy(companyId);
    const today = todayIn(policy.timezone);
    const { start, end } = monthRange(year, month);
    // Allow preparing next month's run early, but not further ahead.
    const limit = monthRange(today.getUTCFullYear(), today.getUTCMonth() + 1).end;
    if (start > new Date(limit.getTime() + 31 * 86_400_000)) throw new BadRequestException('Payroll can only be prepared up to one month ahead');
    const oldest = monthRange(today.getUTCFullYear() - 2, today.getUTCMonth() + 1).start;
    if (start < oldest) throw new BadRequestException(`Payroll can be prepared for the last ${MAX_MONTHS_BACK} months only`);
    const exists = await this.prisma.db.payrollRun.findFirst({ where: { year, month } });
    if (exists) throw new ConflictException(`A payroll run for ${MONTHS[month - 1]} ${year} already exists`);
    const code = await this.sequences.code(companyId, 'PR', 4);
    const run = await this.prisma.db.payrollRun.create({
      data: { companyId, code, year, month, periodStart: start, periodEnd: end, createdById: this.ctx.actor.userId },
    });
    await this.audit.record({ action: 'payroll.run_created', entity: 'PayrollRun', entityId: run.id, summary: `${code} for ${MONTHS[month - 1]} ${year}` });
    return run;
  }

  /** (Re)computes every payslip in the run from current salary, attendance, leave and expenses. */
  async process(id: string) {
    const companyId = this.ctx.companyId;
    const run = await this.find(id);
    if (!['DRAFT', 'PROCESSED'].includes(run.status)) throw new BadRequestException(`A ${run.status.toLowerCase()} run cannot be re-processed`);

    const { periodStart: start, periodEnd: end, year, month } = run;
    const fiscalYear = fiscalYearOf(year, month);
    const fyStart = new Date(Date.UTC(fiscalYear, 3, 1));
    const policy = await this.org.policy(companyId);
    const today = todayIn(policy.timezone);

    const roster = await this.employees.payrollRoster(companyId, start, end);
    const ids = roster.map((e) => e.id);
    const [cfg, structures, calendar, attendance, leave, declarations, reimbursements, ytdRows] = await Promise.all([
      this.compensation.config(companyId),
      this.compensation.structuresAt(companyId, ids, end),
      this.org.calendar(companyId, start, end),
      this.attendance.statuses(companyId, ids, start, end),
      this.leave.approvedLeaveDays(companyId, ids, start, end),
      this.compensation.declarationsFor(companyId, ids, fiscalYear),
      this.expenses.approvedUnpaid(companyId, ids),
      this.prisma.db.payslip.groupBy({
        by: ['employeeId'],
        where: {
          employeeId: { in: ids },
          run: { status: { in: ['APPROVED', 'DISBURSED'] }, id: { not: id } },
          OR: [{ year: fiscalYear, month: { gte: 4 } }, { year: fiscalYear + 1, month: { lte: 3 } }],
          // Only months before this one count as "year to date".
          AND: [{ OR: [{ year: { lt: year } }, { year, month: { lt: month } }] }],
        },
        _sum: { gross: true, basic: true, hra: true, pfEmployee: true, professionalTax: true, tds: true },
      }),
    ]);
    const ytd = new Map(ytdRows.map((r) => [r.employeeId, r._sum]));

    const paid = roster.filter((e) => structures.has(e.id));
    const warnings = roster.flatMap((e) => payrollWarnings(e, structures.has(e.id)));
    const drafts = paid.map((e) => {
      const lop = computeLop({
        periodStart: start, periodEnd: end, joinedOn: e.joinedOn, exitedOn: e.exitedOn, calendar,
        attendance: attendance.get(e.id) ?? new Map(), leave: leave.get(e.id) ?? new Map(),
        lopForAbsence: cfg.lopForAbsence, asOf: today,
      });
      const claims = reimbursements.get(e.id);
      const { pfWages: _pfWages, taxComputation, ...amounts } = computePayslip({
        salary: structures.get(e.id)!, year, month, fiscalYear, daysInMonth: daysInMonth(year, month), lopDays: lop.lopDays,
        remainingMonths: monthsRemainingInFy(month), regime: e.taxRegime,
        declarations: declarations.get(e.id),
        config: { pfEnabled: cfg.pfEnabled, pfCapAtCeiling: cfg.pfCapAtCeiling, esiEnabled: cfg.esiEnabled, ptEnabled: cfg.ptEnabled, state: policy.state },
        gender: e.gender,
        ytd: yearToDate(ytd.get(e.id)),
        reimbursements: claims?.total ?? 0,
      });
      const data: Prisma.PayslipCreateManyInput = {
        companyId, runId: id, employeeId: e.id, code: `${run.code}-${e.code}`, year, month,
        daysInMonth: daysInMonth(year, month), taxRegime: e.taxRegime,
        ...amounts,
        taxComputation: { ...taxComputation, lop } as unknown as Prisma.InputJsonValue,
      };
      return { data, claimIds: claims?.ids ?? [] };
    });

    const updated = await this.prisma.db.$transaction(async (tx) => {
      const old = await tx.payslip.findMany({ where: { runId: id }, select: { id: true } });
      await this.expenses.detach(tx, old.map((p) => p.id));
      await tx.payslip.deleteMany({ where: { runId: id } });
      const slips = await tx.payslip.createManyAndReturn({ data: drafts.map((d) => d.data), select: { id: true, employeeId: true } });
      const slipOf = new Map(slips.map((s) => [s.employeeId, s.id]));
      await this.expenses.attach(tx, drafts.flatMap((d) => d.claimIds.map((claimId) => ({ claimId, payslipId: slipOf.get(d.data.employeeId)! }))));
      const sum = (k: 'gross' | 'totalDeductions' | 'net' | 'pfEmployer' | 'esiEmployer' | 'reimbursements') => sumBy(drafts, (d) => d.data[k] as number);
      return tx.payrollRun.update({
        where: { id },
        data: {
          status: 'PROCESSED', employeesCount: drafts.length, totalGross: sum('gross'), totalDeductions: sum('totalDeductions'),
          totalNet: sum('net'), totalEmployerCost: sum('gross') + sum('pfEmployer') + sum('esiEmployer'), totalReimbursements: sum('reimbursements'),
          processedById: this.ctx.actor.userId, processedAt: new Date(), approvedById: null, approvedAt: null,
        },
      });
    });
    await this.audit.record({ action: 'payroll.processed', entity: 'PayrollRun', entityId: id, summary: `${run.code}: ${drafts.length} payslips, net ₹${updated.totalNet.toLocaleString('en-IN')}` });
    await this.emit(PayrollEvents.Processed, updated);
    return { run: updated, warnings };
  }

  async approve(id: string) {
    const run = await this.find(id);
    if (run.status !== 'PROCESSED') throw new BadRequestException('Only a processed run can be approved');
    if (run.processedById === this.ctx.actor.userId) throw new ForbiddenException('The person who processed payroll cannot also approve it');
    const updated = await this.prisma.db.payrollRun.update({ where: { id }, data: { status: 'APPROVED', approvedById: this.ctx.actor.userId, approvedAt: new Date() } });
    await this.audit.record({ action: 'payroll.approved', entity: 'PayrollRun', entityId: id, summary: `${run.code} approved for disbursal` });
    await this.emit(PayrollEvents.Approved, updated);
    return updated;
  }

  async disburse(id: string) {
    const run = await this.find(id);
    if (run.status !== 'APPROVED') throw new BadRequestException('Payroll must be approved by the CEO/CFO before disbursal');
    const updated = await this.prisma.db.payrollRun.update({ where: { id }, data: { status: 'DISBURSED', disbursedAt: new Date() } });
    const slips = await this.prisma.db.payslip.findMany({ where: { runId: id }, select: { id: true } });
    await this.expenses.markReimbursed(slips.map((s) => s.id));
    await this.audit.record({ action: 'payroll.disbursed', entity: 'PayrollRun', entityId: id, summary: `${run.code} disbursed — ₹${run.totalNet.toLocaleString('en-IN')} to ${run.employeesCount} employees` });
    await this.emit(PayrollEvents.Disbursed, updated);
    return updated;
  }

  async remove(id: string) {
    const run = await this.find(id);
    if (run.status === 'DISBURSED') throw new BadRequestException('A disbursed run cannot be deleted');
    await this.prisma.db.$transaction(async (tx) => {
      const slips = await tx.payslip.findMany({ where: { runId: id }, select: { id: true } });
      await this.expenses.detach(tx, slips.map((s) => s.id));
      await tx.payrollRun.delete({ where: { id } });
    });
    await this.audit.record({ action: 'payroll.deleted', entity: 'PayrollRun', entityId: id, summary: `${run.code} (${MONTHS[run.month - 1]} ${run.year}) deleted` });
  }

  private async find(id: string): Promise<PayrollRun> {
    const run = orNotFound(await this.prisma.db.payrollRun.findUnique({ where: { id } }), 'Payroll run');
    return run;
  }

  private async emit(name: string, run: PayrollRun) {
    const slips = await this.prisma.unscoped.payslip.findMany({ where: { runId: run.id }, select: { id: true, employeeId: true } });
    await this.events.emitAsync(name, {
      companyId: run.companyId, runId: run.id, code: run.code, year: run.year, month: run.month,
      employeeIds: slips.map((s) => s.employeeId), payslipIds: slips.map((s) => s.id),
    } satisfies PayrollRunEvent);
  }
}
