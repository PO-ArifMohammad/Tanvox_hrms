import { WorkCalendar } from '../../../organization/domain/work-calendar';
import { dateOnly } from '../../../../shared/utils/dates';
import { available, leaveDays, proratedQuota } from '../leave-policy';

const calendar = new WorkCalendar([0, 6], [{ date: dateOnly('2026-01-26'), name: 'Republic Day' }]);

describe('leaveDays', () => {
  it('skips weekends and holidays', () => {
    // Fri 23 Jan → Tue 27 Jan 2026: Fri, (Sat, Sun), (Mon = Republic Day), Tue
    expect(leaveDays(calendar, dateOnly('2026-01-23'), dateOnly('2026-01-27'), false)).toBe(2);
  });
  it('counts a half day as 0.5', () => {
    expect(leaveDays(calendar, dateOnly('2026-01-23'), dateOnly('2026-01-23'), true)).toBe(0.5);
  });
  it('rejects half days on non-working days and ranges with no working days', () => {
    expect(() => leaveDays(calendar, dateOnly('2026-01-24'), dateOnly('2026-01-24'), true)).toThrow();
    expect(() => leaveDays(calendar, dateOnly('2026-01-24'), dateOnly('2026-01-26'), false)).toThrow();
  });
  it('rejects reversed ranges', () => {
    expect(() => leaveDays(calendar, dateOnly('2026-01-27'), dateOnly('2026-01-23'), false)).toThrow();
  });
});

describe('proratedQuota', () => {
  it('gives the full quota to people who joined in earlier years', () => {
    expect(proratedQuota(12, 2026, dateOnly('2024-05-01'))).toBe(12);
  });
  it('pro-rates by remaining months for mid-year joiners', () => {
    expect(proratedQuota(12, 2026, dateOnly('2026-03-15'))).toBe(10);
    expect(proratedQuota(18, 2026, dateOnly('2026-10-01'))).toBe(4.5);
  });
  it('gives nothing for a future year', () => {
    expect(proratedQuota(12, 2026, dateOnly('2027-01-01'))).toBe(0);
  });
});

describe('available', () => {
  it('includes carry-forward and adjustments, minus used and pending', () => {
    expect(available({ allocated: 12, carriedForward: 4, adjusted: 1, used: 5, pending: 1.5 })).toBe(10.5);
  });
});
