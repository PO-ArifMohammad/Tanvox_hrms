import type { Shift } from '../../generated/prisma/client';
import { addDays, localHHmm, todayIn } from './dates';

/** Shift timings (local wall clock). General Shift follows the company's working hours; the times here are its default. Night Shift runs past midnight. */
export const SHIFTS: Record<Shift, { label: string; start: string; end: string; overnight: boolean }> = {
  GENERAL: { label: 'General Shift', start: '09:00', end: '18:00', overnight: false },
  A: { label: 'A Shift', start: '06:00', end: '15:00', overnight: false },
  B: { label: 'B Shift', start: '15:00', end: '23:00', overnight: false },
  NIGHT: { label: 'Night Shift', start: '23:00', end: '08:00', overnight: true },
};

export const SHIFT_KEYS = Object.keys(SHIFTS) as Shift[];

/**
 * The attendance day a punch belongs to. A night-shift punch before noon belongs to the shift
 * that started the evening before, so the 8 AM check-out closes the previous day's record.
 */
export function shiftDay(shift: Shift, timeZone: string, now = new Date()): Date {
  const today = todayIn(timeZone, now);
  if (!SHIFTS[shift].overnight) return today;
  return Number(localHHmm(now, timeZone).slice(0, 2)) < 12 ? addDays(today, -1) : today;
}
