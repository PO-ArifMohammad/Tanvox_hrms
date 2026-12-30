import { canChangeRole, canCreateLogin } from '../auth/permissions';
import { PLAN_MODULES } from '../auth/modules';
import { entitlements } from '../auth/subscription';
import { trialExpired, TRIAL_GRACE_DAYS } from '../auth/trial';
import { toCsv } from '../utils/csv';
import { dateOnly } from '../utils/dates';
import { matchAllWords } from '../utils/search';

const DAY = 86_400_000;

describe('shared rules', () => {
  it('gives everything to a company without a subscription, and only the plan to others', () => {
    const plan = { name: 'Starter', monthlyPrice: 4999, maxEmployees: 50, modules: ['leave'] };
    expect(entitlements({ noSubscription: false, plan })).toEqual(plan);
    const free = entitlements({ noSubscription: true, plan });
    expect(free).toMatchObject({ name: 'No subscription', monthlyPrice: 0, maxEmployees: null });
    expect(free.modules).toEqual([...PLAN_MODULES]);
  });

  it('refuses dates that do not exist or are far out of range', () => {
    expect(dateOnly('2028-02-29').toISOString().slice(0, 10)).toBe('2028-02-29');
    for (const bad of ['2026-02-30', '2026-13-01', '0001-01-01', '9999-01-01']) expect(() => dateOnly(bad)).toThrow();
  });

  it('matches every word of a search in any field', () => {
    const where = matchAllWords('  Ishita   Banerjee ', (c) => [{ firstName: c }, { lastName: c }]);
    expect(where).toHaveLength(2);
    expect(matchAllWords('', (c) => [{ firstName: c }])).toHaveLength(0);
  });

  it('keeps a trial working for the grace days, then stops it', () => {
    const daysAgo = (days: number) => new Date(Date.now() - days * DAY);
    expect(trialExpired('TRIAL', daysAgo(TRIAL_GRACE_DAYS - 1))).toBe(false);
    expect(trialExpired('TRIAL', daysAgo(TRIAL_GRACE_DAYS + 1))).toBe(true);
    expect(trialExpired('ACTIVE', new Date(0))).toBe(false);
  });

  it('lets HR promote staff they look after, but never reach their own leaders', () => {
    expect(canChangeRole('HR_MANAGER', 'EMPLOYEE', 'TEAM_LEAD')).toBe(true);
    expect(canChangeRole('HR_MANAGER', 'CEO', 'EMPLOYEE')).toBe(false);
    expect(canChangeRole('HR_MANAGER', 'EMPLOYEE', 'CEO')).toBe(false);
    expect(canCreateLogin('COO', 'HR_MANAGER')).toBe(true);
  });

  it('neutralises formulas in CSV files but keeps phone numbers', () => {
    const csv = toCsv(['Name', 'Mobile'], [['=1+1', '+91 98450 11223']]);
    expect(csv).toContain("'=1+1");
    expect(csv).not.toContain("'+91");
  });
});
