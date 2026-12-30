import { allowedActions, dayStatus, statusAfterPunch, summariseDays, workState } from '../day-status';

const day = (n: number) => new Date(Date.UTC(2026, 11, n));
const calendar = { holidayName: (d: Date) => (d.getUTCDate() === 25 ? 'Christmas' : undefined), isWeeklyOff: (d: Date) => [0, 6].includes(d.getUTCDay()) };
const person = { joinedOn: day(3), exitedOn: day(30) };
const at = (n: number, stored?: 'PRESENT') => dayStatus(day(n), stored, calendar, day(24), person);

describe('day status', () => {
  it('prefers what is stored, then works it out from the calendar', () => {
    expect(at(5, 'PRESENT')).toBe('PRESENT');
    expect(at(2)).toBe('UPCOMING'); // before joining
    expect(at(31)).toBe('UPCOMING'); // after leaving
    expect(at(25)).toBe('HOLIDAY');
    expect(at(5)).toBe('WEEKLY_OFF');
    expect(at(23)).toBe('ABSENT');
    expect(at(24)).toBe('NOT_CHECKED_IN');
    expect(at(28)).toBe('UPCOMING');
  });

  it('offers only the actions that make sense in each state', () => {
    const now = new Date();
    const punches = { checkIn: now, checkOut: null, breakStartedAt: null, breakSeconds: 0 };
    expect(workState(null, false)).toBe('NOT_CHECKED_IN');
    expect(workState(null, true)).toBe('ON_LEAVE');
    expect(workState(punches, false)).toBe('WORKING');
    expect(workState({ ...punches, breakStartedAt: now }, false)).toBe('ON_BREAK');
    expect(workState({ ...punches, checkOut: now }, false)).toBe('CHECKED_OUT');
    expect(allowedActions('ON_BREAK')).toEqual({ canCheckIn: false, canStartBreak: false, canEndBreak: true, canCheckOut: true });
    expect(Object.values(allowedActions('ON_LEAVE'))).toEqual([false, false, false, false]);
  });

  it('keeps work from home and half-day leave when punching', () => {
    expect(statusAfterPunch('WORK_FROM_HOME', true, 'LATE')).toBe('WORK_FROM_HOME');
    expect(statusAfterPunch(undefined, true, 'PRESENT')).toBe('HALF_DAY');
    expect(statusAfterPunch('ON_LEAVE', false, 'LATE')).toBe('LATE');
  });

  it('adds up a month', () => {
    expect(summariseDays([{ status: 'PRESENT', workMinutes: 480 }, { status: 'LATE', workMinutes: 420 }, { status: 'ABSENT', workMinutes: 0 }]))
      .toMatchObject({ present: 2, late: 1, absent: 1, totalWorkMinutes: 900, avgWorkMinutes: 450 });
  });
});
