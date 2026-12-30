import type { AttendanceRecord } from '../../../generated/prisma/client';
import { isoDate, localHHmm } from '../../../shared';
import { formatMinutes } from '../domain/attendance-rules';

const localTime = (instant: Date | null | undefined, timezone: string) => (instant ? localHHmm(instant, timezone) : null);

/** Check-in and check-out as the company's local time. */
export const punchTimes = (r: AttendanceRecord | undefined, timezone: string) => ({
  checkIn: localTime(r?.checkIn, timezone),
  checkOut: localTime(r?.checkOut, timezone),
});

/** A stored record as the API returns it. */
export const recordView = (r: AttendanceRecord, timezone: string) => ({
  ...r,
  date: isoDate(r.date),
  checkInLocal: localTime(r.checkIn, timezone),
  checkOutLocal: localTime(r.checkOut, timezone),
  breakStartedLocal: r.checkOut ? null : localTime(r.breakStartedAt, timezone),
  hours: formatMinutes(r.workMinutes),
  breaks: formatMinutes(Math.floor(r.breakSeconds / 60)),
});
