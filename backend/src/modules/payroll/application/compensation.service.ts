import { BadRequestException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import type { Prisma } from '../../../generated/prisma/client';
import { dateOnly, fiscalYearOf, P, PrismaService, RequestContext, type Tx } from '../../../shared';
import { AuditService } from '../../audit';
import { EmployeeEvents, EmployeesFacade, type EmployeeCreatedEvent } from '../../employees';
import { IdentityFacade } from '../../identity';
import { splitGross, type SalaryComponents } from '../domain/payslip-calculator';
import { ptStates } from '../domain/statutory/professional-tax';

export type PayrollConfigInput = Partial<{
  basicPercentOfGross: number; hraPercentOfBasic: number; pfEnabled: boolean; pfCapAtCeiling: boolean;
  esiEnabled: boolean; ptEnabled: boolean; lopForAbsence: boolean; payDay: number;
}>;

/** Payroll configuration, salary structures and employee tax declarations. */
@Injectable()
export class CompensationService {
  private readonly logger = new Logger(CompensationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContext,
    private readonly employees: EmployeesFacade,
    private readonly audit: AuditService,
    private readonly identity: IdentityFacade,
  ) {}

  // ── Company payroll config ────────────────────────────────

  async config(companyId = this.ctx.companyId) {
    return (
      (await this.prisma.unscoped.payrollConfig.findUnique({ where: { companyId } })) ??
      this.prisma.unscoped.payrollConfig.create({ data: { companyId } })
    );
  }

  /** Default payroll settings for a newly registered company. */
  async bootstrap(tx: Tx, companyId: string) {
    await (tx as unknown as PrismaService['unscoped']).payrollConfig.create({ data: { companyId } });
  }

  async updateConfig(input: PayrollConfigInput) {
    if (input.basicPercentOfGross !== undefined && (input.basicPercentOfGross < 30 || input.basicPercentOfGross > 100)) {
      throw new BadRequestException('Basic should be between 30% and 100% of gross');
    }
    const before = await this.config();
    const updated = await this.prisma.db.payrollConfig.update({ where: { companyId: this.ctx.companyId }, data: input });
    await this.audit.record({ action: 'payroll.config_updated', entity: 'PayrollConfig', entityId: updated.id, summary: 'Payroll settings updated', before, after: input });
    return updated;
  }

  ptStates() {
    return ptStates();
  }

  // ── Salary structures ─────────────────────────────────────

  structures(employeeId: string) {
    return this.prisma.db.salaryStructure.findMany({ where: { employeeId }, orderBy: { effectiveFrom: 'desc' } });
  }

  /** From the API: HR revises salaries, but never their own; the CEO or CFO sets the salary of the people in HR. */
  async reviseAsActor(employeeId: string, input: { effectiveFrom: string; monthlyGross: number } & Partial<SalaryComponents>) {
    if (employeeId === this.ctx.actor.employeeId) throw new ForbiddenException('You cannot change your own salary');
    if (!this.ctx.can(P.PayrollProcess)) {
      await this.employees.get(this.ctx.companyId, employeeId);
      const role = await this.identity.roleOfEmployee(employeeId);
      if (role !== 'HR_MANAGER') throw new ForbiddenException('Salaries are set by HR. You can set the salary of an HR Manager only.');
    }
    return this.addStructure(employeeId, input);
  }

  async addStructure(employeeId: string, input: { effectiveFrom: string; monthlyGross: number } & Partial<SalaryComponents>, companyId = this.ctx.companyId) {
    const employee = await this.employees.get(companyId, employeeId);
    const effectiveFrom = dateOnly(input.effectiveFrom);
    if (effectiveFrom < employee.joinedOn) throw new BadRequestException('Salary cannot take effect before the joining date');
    const cfg = await this.config(companyId);
    const components = this.resolveComponents(input, cfg.basicPercentOfGross, cfg.hraPercentOfBasic);

    const created = await this.prisma.unscoped.salaryStructure.create({
      data: { companyId, employeeId, effectiveFrom, ...components },
    });
    await this.audit.record({
      companyId, action: 'salary.revised', entity: 'Employee', entityId: employeeId,
      summary: `${employee.code}: monthly gross ₹${components.monthlyGross.toLocaleString('en-IN')} from ${input.effectiveFrom}`,
    });
    return created;
  }

  /** Structures in force for each employee on a date (latest effectiveFrom ≤ date). */
  async structuresAt(companyId: string, employeeIds: string[], date: Date) {
    const rows = await this.prisma.unscoped.salaryStructure.findMany({
      where: { companyId, employeeId: { in: employeeIds }, effectiveFrom: { lte: date } },
      orderBy: { effectiveFrom: 'desc' },
    });
    const map = new Map<string, (typeof rows)[number]>();
    for (const r of rows) if (!map.has(r.employeeId)) map.set(r.employeeId, r);
    return map;
  }

  @OnEvent(EmployeeEvents.Created)
  async onEmployeeCreated(e: EmployeeCreatedEvent) {
    if (!e.monthlyGross) return;
    try {
      await this.addStructure(e.employeeId, { effectiveFrom: e.joinedOn.toISOString().slice(0, 10), monthlyGross: e.monthlyGross }, e.companyId);
    } catch (err) {
      this.logger.error(`Could not create salary structure for ${e.employeeId}: ${(err as Error).message}`);
    }
  }

  // ── Tax regime & declarations ─────────────────────────────

  async myTax(fiscalYear?: number) {
    const now = new Date();
    const fy = fiscalYear ?? fiscalYearOf(now.getUTCFullYear(), now.getUTCMonth() + 1);
    const [regime, declaration] = await Promise.all([
      this.employees.taxRegime(this.ctx.companyId, this.ctx.employeeId),
      this.prisma.db.taxDeclaration.findUnique({ where: { employeeId_fiscalYear: { employeeId: this.ctx.employeeId, fiscalYear: fy } } }),
    ]);
    return { fiscalYear: fy, regime, declaration };
  }

  async saveMyTax(input: { fiscalYear: number; regime: 'OLD' | 'NEW'; declaration?: Omit<Prisma.TaxDeclarationCreateInput, 'companyId' | 'employee' | 'fiscalYear'> }) {
    const companyId = this.ctx.companyId;
    const employeeId = this.ctx.employeeId;
    await this.assertRegimeChangeAllowed(companyId, employeeId, input.fiscalYear, input.regime);
    await this.employees.setTaxRegime(companyId, employeeId, input.regime);
    if (input.declaration) {
      await this.prisma.db.taxDeclaration.upsert({
        where: { employeeId_fiscalYear: { employeeId, fiscalYear: input.fiscalYear } },
        create: { companyId, employeeId, fiscalYear: input.fiscalYear, ...input.declaration },
        update: input.declaration,
      });
    }
    return this.myTax(input.fiscalYear);
  }

  async declarationsFor(companyId: string, employeeIds: string[], fiscalYear: number) {
    const rows = await this.prisma.unscoped.taxDeclaration.findMany({ where: { companyId, employeeId: { in: employeeIds }, fiscalYear } });
    return new Map(rows.map((r) => [r.employeeId, r]));
  }

  /** Salaried employees choose the regime for the year; it cannot flip after payroll has been disbursed under it. */
  private async assertRegimeChangeAllowed(companyId: string, employeeId: string, fiscalYear: number, regime: 'OLD' | 'NEW') {
    const current = await this.employees.taxRegime(companyId, employeeId);
    if (current === regime) return;
    const disbursed = await this.prisma.unscoped.payslip.count({
      where: {
        companyId, employeeId, run: { status: 'DISBURSED' },
        OR: [{ year: fiscalYear, month: { gte: 4 } }, { year: fiscalYear + 1, month: { lte: 3 } }],
      },
    });
    if (disbursed && !this.ctx.can(P.PayrollProcess)) {
      throw new ForbiddenException('Tax regime is locked for this year because salary has already been paid under it. Contact HR.');
    }
  }

  private resolveComponents(input: { monthlyGross: number } & Partial<SalaryComponents>, basicPct: number, hraPct: number): SalaryComponents {
    if (input.basic === undefined) return splitGross(input.monthlyGross, basicPct, hraPct);
    const basic = input.basic;
    const hra = input.hra ?? Math.round((basic * hraPct) / 100);
    const conveyance = input.conveyance ?? 0;
    const otherAllowance = input.otherAllowance ?? 0;
    const specialAllowance = input.monthlyGross - basic - hra - conveyance - otherAllowance;
    if (specialAllowance < 0) throw new BadRequestException('Components add up to more than the monthly gross');
    return { monthlyGross: input.monthlyGross, basic, hra, conveyance, otherAllowance, specialAllowance };
  }
}
