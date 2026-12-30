import { PLAN_MODULES } from './modules';

type PlanLike = { name: string; code?: string; monthlyPrice?: number; maxEmployees?: number; modules?: string[] };
/** `maxEmployees: null` means no limit. */
export type Entitlements<P> = Omit<P, 'maxEmployees'> & (P extends { maxEmployees: number } ? { maxEmployees: number | null } : unknown);

/**
 * What a company may use. Normally that is its plan; the platform owner's own company has no
 * subscription and gets everything. Read plan limits through this, never from the plan itself.
 */
export function entitlements<P extends PlanLike>(company: { noSubscription: boolean; plan: P }): Entitlements<P> {
  const { plan } = company;
  if (!company.noSubscription) return plan as unknown as Entitlements<P>;
  return {
    ...plan,
    name: 'No subscription',
    ...('code' in plan ? { code: 'NONE' } : {}),
    ...('monthlyPrice' in plan ? { monthlyPrice: 0 } : {}),
    ...('maxEmployees' in plan ? { maxEmployees: null } : {}),
    ...('modules' in plan ? { modules: [...PLAN_MODULES] } : {}),
  } as unknown as Entitlements<P>;
}
