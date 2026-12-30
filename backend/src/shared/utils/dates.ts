/**
 * Date helpers.
 *
 * Calendar dates (attendance day, leave from/to, holidays) are stored as Postgres DATE
 * and handled in JS as UTC-midnight Date objects, so "2026-06-23" is always the same day
 * no matter where the server runs. Wall-clock times (check-in at 09:12 IST) are real
 * instants converted with the company's time zone.
 */

import { DomainError } from '../errors/domain-error';

const DAY_MS = 86_400_000;

/** "2026-06-23" → Date at 2026-06-23T00:00:00Z. Days that don't exist (30 February, month 13) are refused. */
export function dateOnly(iso: string): Date {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00:00.000Z`) : new Date(NaN);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso) throw new DomainError(`${iso} is not a real date. Use YYYY-MM-DD.`);
  if (iso < '1900-01-01' || iso > '2100-12-31') throw new DomainError(`${iso} is outside the range of dates the portal accepts`);
  return d;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Calendar date for people to read: "5 Jan 2027". */
export function readableDate(d: Date): string {
  return `${d.getUTCDate()} ${SHORT_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Instant for people to read, in the company's time zone: "5 Jan 2027, 10:00 am". */
export function readableDateTime(instant: Date, timeZone: string): string {
  const [h, m] = localHHmm(instant, timeZone).split(':').map(Number);
  return `${readableDate(todayIn(timeZone, instant))}, ${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** Date → "2026-06-23" (UTC calendar day) */
export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * DAY_MS);
}

export function eachDay(from: Date, to: Date): Date[] {
  const out: Date[] = [];
  for (let t = from.getTime(); t <= to.getTime(); t += DAY_MS) out.push(new Date(t));
  return out;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function monthRange(year: number, month: number): { start: Date; end: Date } {
  return { start: new Date(Date.UTC(year, month - 1, 1)), end: new Date(Date.UTC(year, month - 1, daysInMonth(year, month))) };
}

/** Offset of `timeZone` from UTC at the given instant, in minutes (IST → +330). */
export function tzOffsetMinutes(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(instant);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((asUtc - instant.getTime()) / 60_000);
}

/** Today's calendar date in the given zone, as a UTC-midnight Date. */
export function todayIn(timeZone: string, now = new Date()): Date {
  const local = new Date(now.getTime() + tzOffsetMinutes(now, timeZone) * 60_000);
  return dateOnly(local.toISOString().slice(0, 10));
}

/** Local wall-clock "HH:mm" on a calendar day → UTC instant. */
export function zonedTime(day: Date, hhmm: string, timeZone: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const naive = new Date(day.getTime() + (h * 60 + m) * 60_000);
  return new Date(naive.getTime() - tzOffsetMinutes(naive, timeZone) * 60_000);
}

/** UTC instant → local "HH:mm" in the given zone. */
export function localHHmm(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(instant);
}

/** Indian fiscal year (April–March) that contains the given month. FY 2026-27 → 2026. */
export function fiscalYearOf(year: number, month: number): number {
  return month >= 4 ? year : year - 1;
}
