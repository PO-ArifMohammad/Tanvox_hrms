import { Injectable } from '@nestjs/common';
import type { AttendanceStatus } from '../../../generated/prisma/client';
import { isoDate, PrismaService } from '../../../shared';

/** Public API of the attendance module (payroll, reporting). */
@Injectable()
export class AttendanceFacade {
  constructor(private readonly prisma: PrismaService) {}

  /** Stored attendance status per employee per date ("YYYY-MM-DD"). */
  async statuses(companyId: string, employeeIds: string[], from: Date, to: Date): Promise<Map<string, Map<string, AttendanceStatus>>> {
    const rows = await this.prisma.unscoped.attendanceRecord.findMany({
      where: { companyId, employeeId: { in: employeeIds }, date: { gte: from, lte: to } },
      select: { employeeId: true, date: true, status: true },
    });
    const result = new Map<string, Map<string, AttendanceStatus>>();
    for (const r of rows) {
      const m = result.get(r.employeeId) ?? new Map<string, AttendanceStatus>();
      m.set(isoDate(r.date), r.status);
      result.set(r.employeeId, m);
    }
    return result;
  }

  async presentCount(companyId: string, day: Date) {
    return this.prisma.unscoped.attendanceRecord.count({ where: { companyId, date: day, status: { in: ['PRESENT', 'LATE', 'HALF_DAY', 'WORK_FROM_HOME'] } } });
  }
}
