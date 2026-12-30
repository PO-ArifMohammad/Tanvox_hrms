import { Injectable } from '@nestjs/common';
import { PrismaService, type Tx } from '../../../shared';

/** Reimbursement hooks used by payroll. */
@Injectable()
export class ExpensesFacade {
  constructor(private readonly prisma: PrismaService) {}

  /** Approved claims not yet attached to any payslip. */
  async approvedUnpaid(companyId: string, employeeIds: string[]) {
    const rows = await this.prisma.unscoped.expenseClaim.findMany({
      where: { companyId, employeeId: { in: employeeIds }, status: 'APPROVED', payslipId: null },
      select: { id: true, employeeId: true, amount: true },
    });
    const byEmployee = new Map<string, { ids: string[]; total: number }>();
    for (const r of rows) {
      const e = byEmployee.get(r.employeeId) ?? { ids: [], total: 0 };
      e.ids.push(r.id);
      // Added up in paise so that decimals never drift; the payslip rounds the total to the rupee.
      e.total = (Math.round(e.total * 100) + Math.round(Number(r.amount) * 100)) / 100;
      byEmployee.set(r.employeeId, e);
    }
    return byEmployee;
  }

  /** Links claims to the payslips that pay them, all in one statement. */
  async attach(tx: Tx, links: Array<{ claimId: string; payslipId: string }>) {
    if (!links.length) return;
    await (tx as unknown as PrismaService['unscoped']).$executeRaw`
      UPDATE "ExpenseClaim" AS claim SET "payslipId" = link."payslipId"
      FROM unnest(${links.map((l) => l.claimId)}::text[], ${links.map((l) => l.payslipId)}::text[]) AS link("claimId", "payslipId")
      WHERE claim.id = link."claimId"`;
  }

  /** Before payslips are recomputed or a run is deleted, release their claims. */
  async detach(tx: Tx, payslipIds: string[]) {
    if (!payslipIds.length) return;
    await (tx as unknown as PrismaService['unscoped']).expenseClaim.updateMany({ where: { payslipId: { in: payslipIds }, status: 'APPROVED' }, data: { payslipId: null } });
  }

  async markReimbursed(payslipIds: string[]) {
    if (!payslipIds.length) return;
    await this.prisma.unscoped.expenseClaim.updateMany({ where: { payslipId: { in: payslipIds }, status: 'APPROVED' }, data: { status: 'REIMBURSED' } });
  }
}
