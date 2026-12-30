import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { isoDate, P, PrismaService, RequestContext, toCsv, fullName, orNotFound } from '../../../shared';
import { PlatformFacade } from '../../platform';
import { renderPayslipPdf } from './payslip-pdf';
import { MONTHS } from './payroll-run.service';

const SLIP_INCLUDE = {
  run: { select: { status: true, code: true } },
  employee: {
    select: {
      id: true, code: true, firstName: true, lastName: true, pan: true, uan: true, bankAccount: true, joinedOn: true,
      department: { select: { name: true } }, designation: { select: { name: true } },
    },
  },
} as const;

@Injectable()
export class PayslipsService {
  constructor(private readonly prisma: PrismaService, private readonly ctx: RequestContext, private readonly platform: PlatformFacade) {}

  /** Employees only see payslips once the run is disbursed. */
  mine() {
    return this.prisma.db.payslip
      .findMany({ where: { employeeId: this.ctx.employeeId, run: { status: 'DISBURSED' } }, orderBy: [{ year: 'desc' }, { month: 'desc' }] })
      .then((rows) => rows.map((r) => ({ ...r, label: `${MONTHS[r.month - 1]} ${r.year}` })));
  }

  async get(id: string) {
    const slip = orNotFound(await this.prisma.db.payslip.findUnique({ where: { id }, include: SLIP_INCLUDE }), 'Payslip');
    const isOwn = slip.employeeId === this.ctx.actor.employeeId;
    if (isOwn && slip.run.status !== 'DISBURSED' && !this.ctx.can(P.PayrollView)) throw new NotFoundException('Payslip not found');
    if (!isOwn && !this.ctx.can(P.PayrollView)) throw new ForbiddenException();
    return { ...slip, label: `${MONTHS[slip.month - 1]} ${slip.year}` };
  }

  async pdf(id: string) {
    const slip = await this.get(id);
    const company = await this.platform.company(this.ctx.companyId);
    const name = fullName(slip.employee);
    const stream = renderPayslipPdf({
      company: { name: company.legalName ?? company.name, address: company.address, pfRegNo: company.pfRegNo, esiRegNo: company.esiRegNo },
      period: slip.label,
      employee: {
        code: slip.employee.code, name, designation: slip.employee.designation.name, department: slip.employee.department.name,
        pan: slip.employee.pan, uan: slip.employee.uan, bankAccount: slip.employee.bankAccount, joinedOn: isoDate(slip.employee.joinedOn),
      },
      slip,
    });
    return { stream, fileName: `payslip-${slip.employee.code}-${slip.year}-${String(slip.month).padStart(2, '0')}.pdf` };
  }

  // ── Run exports ───────────────────────────────────────────

  private async runSlips(runId: string) {
    const run = orNotFound(await this.prisma.db.payrollRun.findUnique({ where: { id: runId } }), 'Payroll run');
    const slips = await this.prisma.db.payslip.findMany({
      where: { runId },
      include: { employee: { select: { code: true, firstName: true, lastName: true, uan: true, bankName: true, bankAccount: true, ifsc: true, department: { select: { name: true } } } } },
      orderBy: { employee: { code: 'asc' } },
    });
    return { run, slips };
  }

  async registerCsv(runId: string) {
    const { slips } = await this.runSlips(runId);
    return toCsv(
      ['Code', 'Name', 'Department', 'Paid days', 'LOP', 'Basic', 'HRA', 'Special', 'Other', 'Gross', 'PF', 'ESI', 'PT', 'TDS', 'Deductions', 'Reimbursements', 'Net', 'Employer PF', 'Employer ESI'],
      slips.map((s) => [
        s.employee.code, fullName(s.employee), s.employee.department.name, s.paidDays, s.lopDays,
        s.basic, s.hra, s.specialAllowance, s.conveyance + s.otherAllowance + s.bonus, s.gross, s.pfEmployee, s.esiEmployee,
        s.professionalTax, s.tds, s.totalDeductions, s.reimbursements, s.net, s.pfEmployer, s.esiEmployer,
      ]),
    );
  }

  async bankCsv(runId: string) {
    const { run, slips } = await this.runSlips(runId);
    return toCsv(
      ['Beneficiary name', 'Account number', 'IFSC', 'Bank', 'Amount', 'Narration'],
      slips.map((s) => [fullName(s.employee), s.employee.bankAccount ?? 'MISSING', s.employee.ifsc ?? 'MISSING', s.employee.bankName, s.net, `Salary ${MONTHS[run.month - 1]} ${run.year}`]),
    );
  }

  /** Columns of the EPFO Electronic Challan-cum-Return (ECR) for upload preparation. */
  async pfEcrCsv(runId: string) {
    const { slips } = await this.runSlips(runId);
    return toCsv(
      ['UAN', 'Member name', 'Gross wages', 'EPF wages', 'EPS wages', 'EDLI wages', 'EPF contribution (EE)', 'EPS contribution (ER)', 'EPF-EPS difference (ER)', 'NCP days'],
      slips.filter((s) => s.pfEmployee > 0).map((s) => {
        const wages = Math.round(s.pfEmployee / 0.12);
        const epsWages = Math.min(wages, 15_000);
        const eps = Math.min(1_250, Math.round(epsWages * 0.0833));
        return [s.employee.uan ?? 'MISSING', fullName(s.employee), s.gross, wages, epsWages, epsWages, s.pfEmployee, eps, s.pfEmployer - eps, Math.round(s.lopDays)];
      }),
    );
  }
}
