/** Days a company can keep working after its trial ends, so a renewal in progress locks nobody out. */
export const TRIAL_GRACE_DAYS = 7;

export const TRIAL_ENDED_MESSAGE = 'Your company’s trial has ended. Contact the platform administrator to activate it.';

/** True once a trial company is past its end date and the grace period. */
export function trialExpired(status: string | null | undefined, trialEndsAt: Date | null | undefined, now = new Date()): boolean {
  if (status !== 'TRIAL' || !trialEndsAt) return false;
  return now.getTime() > trialEndsAt.getTime() + TRIAL_GRACE_DAYS * 86_400_000;
}
