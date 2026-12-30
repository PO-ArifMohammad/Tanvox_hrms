import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { PrismaService } from '../../../shared';
import { LeaveEvents, type LeaveEvent } from '../../leave';
import { OrganizationFacade } from '../../organization';

/** Keeps the attendance register in sync with approved leave. */
@Injectable()
export class AttendanceListeners {
  constructor(private readonly prisma: PrismaService, private readonly org: OrganizationFacade) {}

  @OnEvent(LeaveEvents.Approved)
  async onLeaveApproved(e: LeaveEvent) {
    const calendar = await this.org.calendar(e.companyId, e.fromDate, e.toDate);
    const days = calendar.workingDays(e.fromDate, e.toDate);
    const day = {
      status: e.countsAsPresent ? ('WORK_FROM_HOME' as const) : ('ON_LEAVE' as const),
      source: 'SYSTEM' as const,
      note: `${e.leaveType} leave ${e.code}${e.halfDay ? ' (half day)' : ''}`,
    };
    // Never overwrite real punches; a half-day leave on a worked day stays as worked.
    await this.prisma.unscoped.$transaction([
      this.prisma.unscoped.attendanceRecord.updateMany({ where: { employeeId: e.employeeId, date: { in: days }, checkIn: null }, data: day }),
      this.prisma.unscoped.attendanceRecord.createMany({
        data: days.map((date) => ({ companyId: e.companyId, employeeId: e.employeeId, date, ...day })),
        skipDuplicates: true,
      }),
    ]);
  }

  @OnEvent(LeaveEvents.Cancelled)
  async onLeaveCancelled(e: LeaveEvent) {
    if (!e.wasApproved) return;
    await this.prisma.unscoped.attendanceRecord.deleteMany({
      where: { companyId: e.companyId, employeeId: e.employeeId, date: { gte: e.fromDate, lte: e.toDate }, source: 'SYSTEM', checkIn: null },
    });
  }
}
