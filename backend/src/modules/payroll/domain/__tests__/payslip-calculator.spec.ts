import { WorkCalendar } from '../../../organization/domain/work-calendar';
import { dateOnly } from '../../../../shared/utils/dates';
import { computeLop } from '../lop';
import { computePayslip, monthsRemainingInFy, splitGross, type PayslipInput } from '../payslip-calculator';

const ZERO_YTD = { gross: 0, basic: 0, hra: 0, pfEmployee: 0, professionalTax: 0, tds: 0 };
const input = (over: Partial<PayslipInput> = {}): PayslipInput => ({
  salary: splitGross(100_000, 50, 40), year: 2026, month: 6, fiscalYear: 2026, daysInMonth: 30, lopDays: 0, remainingMonths: monthsRemainingInFy(6),
  regime: 'NEW', config: { pfEnabled: true, pfCapAtCeiling: true, esiEnabled: true, ptEnabled: true, state: 'KA' }, ytd: ZERO_YTD, ...over,
});

describe('splitGross', () => {
  it('derives basic, HRA and a balancing special allowance', () => {
    expect(splitGross(100_000, 50, 40)).toMatchObject({ basic: 50_000, hra: 20_000, specialAllowance: 30_000 });
  });
});

describe('monthsRemainingInFy', () => {
  it('counts months after this one until March', () => {
    expect(monthsRemainingInFy(4)).toBe(11);
    expect(monthsRemainingInFy(12)).toBe(3);
    expect(monthsRemainingInFy(3)).toBe(0);
  });
});

describe('computePayslip', () => {
  it('pays the full gross with no LOP and balances net', () => {
    const p = computePayslip(input());
    expect(p.gross).toBe(100_000);
    expect(p.pfEmployee).toBe(1_800);
    expect(p.esiEmployee).toBe(0);
    expect(p.professionalTax).toBe(200);
    expect(p.totalDeductions).toBe(p.pfEmployee + p.esiEmployee + p.professionalTax + p.tds);
    expect(p.net).toBe(p.gross - p.totalDeductions + p.reimbursements);
  });

  it('pro-rates earnings for loss-of-pay days', () => {
    const p = computePayslip(input({ lopDays: 3 }));
    expect(p.paidDays).toBe(27);
    expect(p.gross).toBe(90_000);
  });

  it('deducts no TDS when projected income is within the rebate', () => {
    expect(computePayslip(input({ salary: splitGross(80_000, 50, 40) })).tds).toBe(0);
  });

  it('spreads the remaining annual tax over the months left', () => {
    const p = computePayslip(input({ salary: splitGross(200_000, 50, 40) }));
    const t = p.taxComputation;
    expect(t.monthsLeftIncludingThis).toBe(10);
    expect(p.tds).toBe(Math.round(t.totalTax / 10));
  });

  it('adds reimbursements to net pay without taxing them', () => {
    const a = computePayslip(input());
    const b = computePayslip(input({ reimbursements: 5_000 }));
    expect(b.net - a.net).toBe(5_000);
    expect(b.tds).toBe(a.tds);
  });

  it('applies ESI for low earners', () => {
    const p = computePayslip(input({ salary: splitGross(19_500, 50, 40) }));
    expect(p.esiEmployee).toBe(Math.ceil(19_500 * 0.0075));
    expect(p.esiEmployer).toBe(Math.ceil(19_500 * 0.0325));
  });
});

describe('computeLop', () => {
  // June 2026: weekends off, no holidays.
  const calendar = new WorkCalendar([0, 6], []);
  const period = { periodStart: dateOnly('2026-06-01'), periodEnd: dateOnly('2026-06-30'), calendar, asOf: dateOnly('2026-06-30') };
  const presentAll = () => new Map(calendar.workingDays(period.periodStart, period.periodEnd).map((d) => [d.toISOString().slice(0, 10), 'PRESENT' as const]));

  it('counts calendar days before joining', () => {
    const r = computeLop({ ...period, joinedOn: dateOnly('2026-06-11'), exitedOn: null, attendance: presentAll(), leave: new Map(), lopForAbsence: true });
    expect(r.notEmployedDays).toBe(10);
    expect(r.lopDays).toBe(10);
  });

  it('counts unpaid leave, absences and half days', () => {
    const attendance = presentAll();
    attendance.delete('2026-06-02'); // absent
    attendance.set('2026-06-03', 'HALF_DAY' as never);
    const leave = new Map([['2026-06-04', { fraction: 1, isPaid: false, countsAsPresent: false }], ['2026-06-05', { fraction: 1, isPaid: true, countsAsPresent: false }]]);
    attendance.delete('2026-06-04');
    attendance.delete('2026-06-05');
    const r = computeLop({ ...period, joinedOn: dateOnly('2020-01-01'), exitedOn: null, attendance, leave, lopForAbsence: true });
    expect(r).toMatchObject({ absentDays: 1, halfDays: 0.5, unpaidLeaveDays: 1, lopDays: 2.5 });
  });

  it('does not penalise future days when payroll runs early', () => {
    const r = computeLop({ ...period, asOf: dateOnly('2026-06-15'), joinedOn: dateOnly('2020-01-01'), exitedOn: null, attendance: new Map(), leave: new Map(), lopForAbsence: true });
    expect(r.absentDays).toBe(calendar.workingDays(period.periodStart, dateOnly('2026-06-15')).length);
  });
});
