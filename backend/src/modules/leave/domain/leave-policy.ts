import { DomainError } from '../../../shared/errors/domain-error';
import type { WorkCalendar } from '../../organization';

/** Default leave types seeded for a new company (HR can edit quotas and rules). */
export const DEFAULT_LEAVE_TYPES = [
  { code: 'CL', name: 'Casual', annualQuota: 12, allowHalfDay: true },
  { code: 'SL', name: 'Sick', annualQuota: 10, allowHalfDay: true },
  { code: 'EL', name: 'Earned', annualQuota: 18, carryForward: true, maxCarryForward: 30, allowHalfDay: false },
  { code: 'WFH', name: 'WFH', annualQuota: 6, minNoticeHours: 24, countsAsPresent: true, allowHalfDay: false },
  { code: 'CO', name: 'Comp Off', annualQuota: 0, allowHalfDay: true },
  { code: 'LOP', name: 'Loss of Pay', annualQuota: 0, unlimited: true, isPaid: false, allowHalfDay: true },
];

export interface BalanceLike {
  allocated: number;
  carriedForward: number;
  adjusted: number;
  used: number;
  pending: number;
}

export function available(b: BalanceLike): number {
  return round1(b.allocated + b.carriedForward + b.adjusted - b.used - b.pending);
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Rounds to the nearest half day. */
export function roundHalf(n: number): number {
  return Math.round(n * 2) / 2;
}

/**
 * A half-year allocation pro-rated for someone who joined during the period: joining in the
 * third month of a six-month period → 4/6 of the days.
 */
export function proratedForPeriod(days: number, periodStart: Date, periodEnd: Date, joinedOn: Date): number {
  if (joinedOn <= periodStart) return days;
  if (joinedOn > periodEnd) return 0;
  const monthsIn = (joinedOn.getUTCFullYear() - periodStart.getUTCFullYear()) * 12 + joinedOn.getUTCMonth() - periodStart.getUTCMonth();
  return roundHalf((days * (6 - monthsIn)) / 6);
}

/** Default half-year allocation when HR hasn't set one: half the annual quota. */
export function defaultPeriodDays(annualQuota: number): number {
  return roundHalf(annualQuota / 2);
}

/** @deprecated calendar-year proration. */
export function proratedQuota(quota: number, year: number, joinedOn: Date): number {
  if (joinedOn.getUTCFullYear() < year) return quota;
  if (joinedOn.getUTCFullYear() > year) return 0;
  const monthsRemaining = 12 - joinedOn.getUTCMonth();
  return roundHalf((quota * monthsRemaining) / 12);
}

/**
 * Number of leave days a request consumes: working days only (weekly offs and holidays
 * are free), or 0.5 for a half-day request on a working day.
 */
export function leaveDays(calendar: WorkCalendar, from: Date, to: Date, halfDay: boolean): number {
  if (to < from) throw new DomainError('"To" date must be on or after the "From" date');
  if (halfDay) {
    if (from.getTime() !== to.getTime()) throw new DomainError('A half-day request must be for a single date');
    if (!calendar.isWorkingDay(from)) throw new DomainError('The selected date is not a working day');
    return 0.5;
  }
  const days = calendar.workingDays(from, to).length;
  if (days === 0) throw new DomainError('The selected dates contain no working days');
  return days;
}
