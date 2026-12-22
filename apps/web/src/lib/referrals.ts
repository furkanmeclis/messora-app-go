/** The referral programme's lists (shared by server and client code). */

export const REFERRAL_TABS = [
    'review',
    'all',
    'rewards',
    'codes',
    'settings',
] as const;
export type ReferralTab = (typeof REFERRAL_TABS)[number];

export const REFERRAL_STATUSES = [
    'signed_up',
    'on_hold',
    'review',
    'qualified',
    'rejected',
    'cancelled',
    'revoked',
] as const;

/** The reward kinds a tier can give (message_balance is retired). */
export const REFERRAL_REWARD_KINDS = [
    'ai_credits',
    'trial_days',
    'feature',
    'period_extension',
    'extension',
] as const;

/** The sign-up link's invitation parameter (?invite=CODE). */
export const INVITE_PARAM = 'invite';

/** An invitation code as the API stores it, or undefined when it cannot be one. */
export function cleanInvite(v: unknown): string | undefined {
    if (typeof v !== 'string') return undefined;
    const c = v.replace(/[\s-]/g, '').toUpperCase();
    return /^[A-Z0-9]{6,16}$/.test(c) ? c : undefined;
}
