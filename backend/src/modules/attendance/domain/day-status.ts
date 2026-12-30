import type { AttendanceStatus } from '../../../generated/prisma/client';
import { averageOf, countWhere, sumBy } from '../../../shared/utils/collections';
import { PRESENT_STATUSES, type PunchState } from './attendance-rules';

/** A day's state as shown in the UI — stored statuses plus ones derived from the calendar. */
export type DayStatus = AttendanceStatus | 'NOT_CHECKED_IN' | 'UPCOMING';

/** What someone can do next: drives the check-in card. */
export type WorkState = 'NOT_CHECKED_IN' | 'ON_LEAVE' | 'WORKING' | 'ON_BREAK' | 'CHECKED_OUT';

interface CalendarLike {
  holidayName(day: Date): string | undefined;
  isWeeklyOff(day: Date): boolean;
}

export interface EmploymentDates { joinedOn: Date; exitedOn: Date | null }

export function dayStatus(day: Date, stored: AttendanceStatus | undefined, calendar: CalendarLike, today: Date, person: EmploymentDates): DayStatus {
  if (stored) return stored;
  if (day < person.joinedOn || (person.exitedOn && day > person.exitedOn)) return 'UPCOMING';
  if (calendar.holidayName(day)) return 'HOLIDAY';
  if (calendar.isWeeklyOff(day)) return 'WEEKLY_OFF';
  if (day > today) return 'UPCOMING';
  return day.getTime() === today.getTime() ? 'NOT_CHECKED_IN' : 'ABSENT';
}

export function workState(punches: PunchState | null, onFullLeave: boolean): WorkState {
  if (!punches?.checkIn) return onFullLeave ? 'ON_LEAVE' : 'NOT_CHECKED_IN';
  if (punches.checkOut) return 'CHECKED_OUT';
  return punches.breakStartedAt ? 'ON_BREAK' : 'WORKING';
}

/** The buttons available in each state. Check-in happens once a day; after a break people resume. */
export function allowedActions(state: WorkState) {
  const none = { canCheckIn: false, canStartBreak: false, canEndBreak: false, canCheckOut: false };
  switch (state) {
    case 'NOT_CHECKED_IN':
      return { ...none, canCheckIn: true };
    case 'WORKING':
      return { ...none, canStartBreak: true, canCheckOut: true };
    case 'ON_BREAK':
      return { ...none, canEndBreak: true, canCheckOut: true };
    case 'ON_LEAVE':
    case 'CHECKED_OUT':
      return none;
  }
}

/** Working from home stays as recorded, and half-day leave always makes the day a half day. */
export function statusAfterPunch(current: AttendanceStatus | undefined, halfDayLeave: boolean, worked: AttendanceStatus): AttendanceStatus {
  if (current === 'WORK_FROM_HOME') return 'WORK_FROM_HOME';
  return halfDayLeave ? 'HALF_DAY' : worked;
}

const isPresent = (status: DayStatus) => (PRESENT_STATUSES as DayStatus[]).includes(status);

/** Month totals for one person. */
export function summariseDays(days: Array<{ status: DayStatus; workMinutes: number }>) {
  const count = (status: DayStatus) => countWhere(days, (d) => d.status === status);
  const worked = days.filter((d) => d.workMinutes > 0);
  return {
    present: countWhere(days, (d) => isPresent(d.status)),
    late: count('LATE'),
    halfDays: count('HALF_DAY'),
    onLeave: count('ON_LEAVE'),
    wfh: count('WORK_FROM_HOME'),
    absent: count('ABSENT'),
    holidays: count('HOLIDAY'),
    totalWorkMinutes: sumBy(worked, (d) => d.workMinutes),
    avgWorkMinutes: averageOf(worked, (d) => d.workMinutes),
  };
}

/** Totals for everyone on one day. */
export function summariseTeamDay(rows: Array<{ status: DayStatus; workMinutes: number }>) {
  const count = (...statuses: DayStatus[]) => countWhere(rows, (r) => statuses.includes(r.status));
  return {
    total: rows.length,
    present: count('PRESENT', 'LATE', 'HALF_DAY', 'WORK_FROM_HOME'),
    late: count('LATE'),
    onLeave: count('ON_LEAVE'),
    absent: count('ABSENT', 'NOT_CHECKED_IN'),
    avgWorkMinutes: averageOf(rows.filter((r) => r.workMinutes > 0), (r) => r.workMinutes),
  };
}
