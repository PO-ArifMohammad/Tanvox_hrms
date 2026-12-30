import type { AttendanceStatus } from '../../../generated/prisma/client';
import { zonedTime } from '../../../shared/utils/dates';

export interface WorkPolicy {
  timezone: string;
  workStart: string;
  lateGraceMinutes: number;
  halfDayMinutes: number;
}

/** Late if the first punch is after start-of-day plus the grace period. */
export function isLate(day: Date, checkIn: Date, policy: WorkPolicy): boolean {
  const cutoff = zonedTime(day, policy.workStart, policy.timezone).getTime() + policy.lateGraceMinutes * 60_000;
  return checkIn.getTime() > cutoff;
}

/**
 * Status for a day with punches. Less than the half-day threshold counts as a half day
 * (feeds loss-of-pay in payroll); otherwise present, flagged late if applicable.
 */
export function classify(
  day: Date,
  checkIn: Date,
  checkOut: Date | null,
  policy: WorkPolicy,
  breakSeconds = 0,
): { status: AttendanceStatus; workMinutes: number } {
  const late = isLate(day, checkIn, policy);
  if (!checkOut) return { status: late ? 'LATE' : 'PRESENT', workMinutes: 0 };
  const workMinutes = Math.max(0, Math.floor((secondsSince(checkIn, checkOut) - breakSeconds) / 60));
  if (workMinutes < policy.halfDayMinutes) return { status: 'HALF_DAY', workMinutes };
  return { status: late ? 'LATE' : 'PRESENT', workMinutes };
}

/** Whole seconds from `from` to `to`, never negative. */
export function secondsSince(from: Date, to: Date): number {
  return Math.max(0, Math.floor((to.getTime() - from.getTime()) / 1000));
}

export interface PunchState {
  checkIn: Date | null;
  checkOut: Date | null;
  breakStartedAt: Date | null;
  breakSeconds: number;
}

/**
 * Net seconds worked at `now`: time since check-in, less completed breaks and any break
 * in progress. Frozen once checked out. Seconds so the UI timer can tick from it.
 */
export function workedSeconds(p: PunchState, now: Date): number {
  if (!p.checkIn) return 0;
  const end = p.checkOut ?? p.breakStartedAt ?? now;
  return Math.max(0, secondsSince(p.checkIn, end) - p.breakSeconds);
}

/** Seconds of break taken so far, including a break in progress. */
export function breakSeconds(p: PunchState, now: Date): number {
  const running = p.breakStartedAt && !p.checkOut ? secondsSince(p.breakStartedAt, now) : 0;
  return p.breakSeconds + running;
}

/** Statuses that count as a full worked/paid day. */
export const PRESENT_STATUSES: AttendanceStatus[] = ['PRESENT', 'LATE', 'WORK_FROM_HOME'];

export function formatMinutes(mins: number): string {
  if (!mins) return '—';
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
}
