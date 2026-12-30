import type { AttendanceStatus } from '../../../generated/prisma/client';
import { eachDay, isoDate } from '../../../shared/utils/dates';
import type { LeaveDay } from '../../leave';
import type { WorkCalendar } from '../../organization';

export interface LopInput {
  periodStart: Date;
  periodEnd: Date;
  joinedOn: Date;
  exitedOn: Date | null;
  calendar: WorkCalendar;
  attendance: Map<string, AttendanceStatus>;
  leave: Map<string, LeaveDay>;
  /** Treat unmarked past working days as absent (loss of pay) */
  lopForAbsence: boolean;
  /** Days after this are not yet known — assumed worked when payroll is run in advance */
  asOf: Date;
}

export interface LopBreakdown {
  lopDays: number;
  notEmployedDays: number;
  unpaidLeaveDays: number;
  absentDays: number;
  halfDays: number;
}

/**
 * Loss-of-pay days for a month (calendar-day basis):
 *  - every calendar day before joining or after exit;
 *  - approved unpaid leave (LOP type) on working days;
 *  - working days with no attendance and no leave (if enabled), half for half-days.
 */
export function computeLop(i: LopInput): LopBreakdown {
  let notEmployedDays = 0;
  let unpaidLeaveDays = 0;
  let absentDays = 0;
  let halfDays = 0;

  for (const day of eachDay(i.periodStart, i.periodEnd)) {
    if (day < i.joinedOn || (i.exitedOn && day > i.exitedOn)) {
      notEmployedDays += 1;
      continue;
    }
    if (!i.calendar.isWorkingDay(day)) continue;
    const key = isoDate(day);
    const leave = i.leave.get(key);
    if (leave && !leave.countsAsPresent) {
      if (!leave.isPaid) unpaidLeaveDays += leave.fraction;
      if (leave.fraction === 1) continue;
      // Half-day leave: the other half must be covered by attendance.
      const status = i.attendance.get(key);
      if (i.lopForAbsence && day <= i.asOf && (!status || status === 'ABSENT')) absentDays += 0.5;
      continue;
    }
    if (!i.lopForAbsence || day > i.asOf) continue;
    const status = i.attendance.get(key);
    if (!status || status === 'ABSENT') absentDays += 1;
    else if (status === 'HALF_DAY') halfDays += 0.5;
  }
  return { lopDays: notEmployedDays + unpaidLeaveDays + absentDays + halfDays, notEmployedDays, unpaidLeaveDays, absentDays, halfDays };
}
