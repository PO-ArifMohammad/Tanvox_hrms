import { Injectable } from '@nestjs/common';
import { eachDay, isoDate, PrismaService, type Tx } from '../../../shared';
import { DEFAULT_LEAVE_TYPES } from '../domain/leave-policy';

export interface LeaveDay {
  /** 1 for a full day, 0.5 for a half day */
  fraction: number;
  isPaid: boolean;
  countsAsPresent: boolean;
}

/** Public API of the leave module (used by payroll, onboarding and reporting). */
@Injectable()
export class LeaveFacade {
  constructor(private readonly prisma: PrismaService) {}

  async bootstrap(tx: Tx, companyId: string) {
    const client = tx as unknown as PrismaService['unscoped'];
    await client.leaveType.createMany({ data: DEFAULT_LEAVE_TYPES.map((t) => ({ ...t, companyId })), skipDuplicates: true });
  }

  /** Approved leave per employee per date within [from, to] — dates as "YYYY-MM-DD". */
  async approvedLeaveDays(companyId: string, employeeIds: string[], from: Date, to: Date): Promise<Map<string, Map<string, LeaveDay>>> {
    const requests = await this.prisma.unscoped.leaveRequest.findMany({
      where: { companyId, employeeId: { in: employeeIds }, status: 'APPROVED', fromDate: { lte: to }, toDate: { gte: from } },
      include: { leaveType: { select: { isPaid: true, countsAsPresent: true } } },
    });
    const result = new Map<string, Map<string, LeaveDay>>();
    for (const r of requests) {
      const byDate = result.get(r.employeeId) ?? new Map<string, LeaveDay>();
      const start = r.fromDate > from ? r.fromDate : from;
      const end = r.toDate < to ? r.toDate : to;
      for (const d of eachDay(start, end)) {
        byDate.set(isoDate(d), { fraction: r.halfDay ? 0.5 : 1, isPaid: r.leaveType.isPaid, countsAsPresent: r.leaveType.countsAsPresent });
      }
      result.set(r.employeeId, byDate);
    }
    return result;
  }

  /** Approved leave for half of the day (work-from-home does not count: that is a full working day). */
  async hasHalfDayLeave(companyId: string, employeeId: string, day: Date) {
    const found = await this.prisma.unscoped.leaveRequest.findFirst({
      where: { companyId, employeeId, status: 'APPROVED', halfDay: true, fromDate: { lte: day }, toDate: { gte: day }, leaveType: { countsAsPresent: false } },
      select: { id: true },
    });
    return !!found;
  }

  pendingCount(companyId: string) {
    return this.prisma.unscoped.leaveRequest.count({ where: { companyId, status: 'PENDING' } });
  }
}
