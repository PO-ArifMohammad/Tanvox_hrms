import { DomainError } from '../errors/domain-error';

/**
 * Leave is allocated per half of the financial year. A period is identified by YYYYMM of its
 * first month: with an April financial year, 202604 = Apr–Sep 2026 and 202610 = Oct 2026–Mar 2027.
 */
export interface LeavePeriod {
  key: number;
  start: Date;
  /** Inclusive last day */
  end: Date;
  label: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** First month (1–12) of each half for a financial year starting in `fyStartMonth`. */
function halfStarts(fyStartMonth: number): [number, number] {
  return [fyStartMonth, ((fyStartMonth + 5) % 12) + 1];
}

export function periodFromKey(key: number): LeavePeriod {
  const year = Math.floor(key / 100);
  const month = key % 100;
  if (month < 1 || month > 12) throw new DomainError('That leave period does not exist');
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month - 1 + 6, 0));
  const endMonth = end.getUTCMonth();
  return {
    key, start, end,
    label: `${MONTHS[month - 1]} ${year} – ${MONTHS[endMonth]} ${end.getUTCFullYear()}`,
  };
}

/** The half-year period containing a date. */
export function periodOf(date: Date, fyStartMonth: number): LeavePeriod {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + 1;
  const [a, b] = halfStarts(fyStartMonth);
  // The latest half-start on or before this month (looking back up to a year).
  for (let back = 0; back < 12; back++) {
    const month = ((m - 1 - back + 120) % 12) + 1;
    if (month === a || month === b) {
      const year = m - back <= 0 ? y - 1 : y;
      return periodFromKey(year * 100 + month);
    }
  }
  throw new Error('unreachable');
}

export function shiftPeriod(key: number, halves: number): number {
  const p = periodFromKey(key);
  const d = new Date(Date.UTC(p.start.getUTCFullYear(), p.start.getUTCMonth() + 6 * halves, 1));
  return d.getUTCFullYear() * 100 + d.getUTCMonth() + 1;
}

export const previousPeriod = (key: number) => shiftPeriod(key, -1);
export const nextPeriod = (key: number) => shiftPeriod(key, 1);
