import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { isoDate, localHHmm, PrismaService, RequestContext, SHIFTS } from '../../../shared';
import { OrganizationFacade } from '../../organization';
import { breakSeconds, classify, secondsSince, workedSeconds } from '../domain/attendance-rules';
import { allowedActions, statusAfterPunch, workState } from '../domain/day-status';
import { AttendancePolicyService } from './attendance-policy.service';
import { recordView } from './attendance.view';

/** Self-service punches: check in, breaks and check out. */
@Injectable()
export class PunchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContext,
    private readonly org: OrganizationFacade,
    private readonly policies: AttendancePolicyService,
  ) {}

  async today() {
    const employeeId = this.ctx.employeeId;
    const { policy, day, shift } = await this.policies.shiftPolicy(employeeId);
    const [record, calendar, halfDayLeave] = await Promise.all([
      this.recordOn(employeeId, day),
      this.org.calendar(this.ctx.companyId, day, day),
      this.policies.onHalfDayLeave(employeeId, day),
    ]);
    const now = new Date();
    const state = workState(record, record?.status === 'ON_LEAVE' && !halfDayLeave);
    return {
      date: isoDate(day),
      serverTime: now.toISOString(),
      policy: { workStart: policy.workStart, workEnd: policy.workEnd, lateGraceMinutes: policy.lateGraceMinutes, timezone: policy.timezone, shift, shiftLabel: SHIFTS[shift].label },
      isWorkingDay: calendar.isWorkingDay(day),
      holiday: calendar.holidayName(day) ?? null,
      record: record ? recordView(record, policy.timezone) : null,
      /** Live figures computed on the server so the UI timer doesn't depend on the PC clock. */
      workedSeconds: record ? workedSeconds(record, now) : 0,
      breakSeconds: record ? breakSeconds(record, now) : 0,
      state,
      /** On approved leave for half of today; the other half is worked. */
      halfDayLeave,
      ...allowedActions(state),
    };
  }

  async checkIn() {
    const employeeId = this.ctx.employeeId;
    const { policy, day } = await this.policies.shiftPolicy(employeeId);
    const [existing, halfDayLeave] = await Promise.all([this.recordOn(employeeId, day), this.policies.onHalfDayLeave(employeeId, day)]);
    if (existing?.checkIn) {
      throw new ConflictException(
        existing.checkOut
          ? `You have already checked in and out today. Check-in is available once a day.`
          : `You already checked in today at ${localHHmm(existing.checkIn, policy.timezone)}${existing.breakStartedAt ? ' — use “Resume” to end your break' : ''}`,
      );
    }
    if (existing?.status === 'ON_LEAVE' && !halfDayLeave) throw new BadRequestException('You are on approved leave today. Cancel the leave first if you are working.');

    const now = new Date();
    const status = statusAfterPunch(existing?.status, halfDayLeave, classify(day, now, null, policy).status);
    const record = existing
      ? await this.prisma.db.attendanceRecord.update({ where: { id: existing.id }, data: { checkIn: now, status, source: 'WEB' } })
      : await this.prisma.db.attendanceRecord.create({ data: { companyId: this.ctx.companyId, employeeId, date: day, checkIn: now, status, source: 'WEB' } });
    return recordView(record, policy.timezone);
  }

  async startBreak() {
    const { record, policy } = await this.openRecord();
    if (record.breakStartedAt) throw new ConflictException(`You are already on a break since ${localHHmm(record.breakStartedAt, policy.timezone)}`);
    const updated = await this.prisma.db.attendanceRecord.update({ where: { id: record.id }, data: { breakStartedAt: new Date() } });
    return recordView(updated, policy.timezone);
  }

  async endBreak() {
    const { record, policy } = await this.openRecord();
    if (!record.breakStartedAt) throw new BadRequestException('You are not on a break');
    const updated = await this.prisma.db.attendanceRecord.update({
      where: { id: record.id },
      data: { breakStartedAt: null, breakSeconds: record.breakSeconds + secondsSince(record.breakStartedAt, new Date()), breakCount: record.breakCount + 1 },
    });
    return recordView(updated, policy.timezone);
  }

  async checkOut() {
    const { record, policy, day } = await this.openRecord();
    const now = new Date();
    // Checking out during a break closes the break first.
    const breakSeconds = record.breakSeconds + (record.breakStartedAt ? secondsSince(record.breakStartedAt, now) : 0);
    const result = classify(day, record.checkIn!, now, policy, breakSeconds);
    const halfDayLeave = await this.policies.onHalfDayLeave(record.employeeId, day);
    const updated = await this.prisma.db.attendanceRecord.update({
      where: { id: record.id },
      data: {
        checkOut: now, workMinutes: result.workMinutes, breakSeconds, breakStartedAt: null,
        breakCount: record.breakCount + (record.breakStartedAt ? 1 : 0),
        status: statusAfterPunch(record.status, halfDayLeave, result.status),
      },
    });
    return recordView(updated, policy.timezone);
  }

  private recordOn(employeeId: string, date: Date) {
    return this.prisma.db.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId, date } } });
  }

  /** Today's record for the caller, which must be checked in and not yet checked out. */
  private async openRecord() {
    const { policy, day } = await this.policies.shiftPolicy(this.ctx.employeeId);
    const record = await this.recordOn(this.ctx.employeeId, day);
    if (!record?.checkIn) throw new BadRequestException('You have not checked in today');
    if (record.checkOut) throw new ConflictException(`You already checked out at ${localHHmm(record.checkOut, policy.timezone)}`);
    return { record, policy, day };
  }
}
