import { breakSeconds, classify, workedSeconds } from '../attendance-rules';

const policy = { timezone: 'Asia/Kolkata', workStart: '09:30', lateGraceMinutes: 15, halfDayMinutes: 240 };
const day = new Date('2026-12-08T00:00:00Z');
// 09:30 IST = 04:00 UTC
const at = (hhmm: string) => new Date(`2026-12-08T${hhmm}:00+05:30`);

describe('attendance rules with breaks', () => {
  it('subtracts break minutes from worked time', () => {
    const r = classify(day, at('09:30'), at('18:30'), policy, 3600);
    expect(r.workMinutes).toBe(8 * 60);
    expect(r.status).toBe('PRESENT');
  });

  it('a long break can push the day under the half-day threshold', () => {
    const r = classify(day, at('09:30'), at('14:00'), policy, 3600);
    expect(r.workMinutes).toBe(210);
    expect(r.status).toBe('HALF_DAY');
  });

  it('worked time keeps running until a break starts, then freezes', () => {
    const p = { checkIn: at('09:30'), checkOut: null, breakStartedAt: at('13:00'), breakSeconds: 0 };
    expect(workedSeconds(p, at('13:45'))).toBe(3.5 * 3600);
    expect(breakSeconds(p, at('13:45'))).toBe(45 * 60);
  });

  it('after resuming, completed breaks are excluded', () => {
    const p = { checkIn: at('09:30'), checkOut: null, breakStartedAt: null, breakSeconds: 45 * 60 };
    expect(workedSeconds(p, at('15:00'))).toBe(5.5 * 3600 - 45 * 60);
  });

  it('is frozen once checked out', () => {
    const p = { checkIn: at('09:30'), checkOut: at('18:30'), breakStartedAt: null, breakSeconds: 3600 };
    expect(workedSeconds(p, at('23:00'))).toBe(8 * 3600);
    expect(breakSeconds(p, at('23:00'))).toBe(3600);
  });

  it('a 2-second break is still taken off worked time (no rounding jump)', () => {
    const p = { checkIn: at('09:30'), checkOut: null, breakStartedAt: null, breakSeconds: 2 };
    expect(workedSeconds(p, new Date(at('09:30').getTime() + 10_000))).toBe(8);
  });

  it('never goes negative', () => {
    expect(workedSeconds({ checkIn: null, checkOut: null, breakStartedAt: null, breakSeconds: 0 }, at('10:00'))).toBe(0);
  });
});
