/**
 * The examples of the fair use settings (admin panel → Platform settings →
 * Fair use): what the two limits mean in numbers.
 */

/** The jobs a server of the example runs at once. */
export const EXAMPLE_JOBS = 20;
/** The people the example campaign goes to. */
export const EXAMPLE_RECIPIENTS = 10_000;

/** How many of `jobs` one company may hold (rounded up, as the worker does). */
export function jobsOfShare(share: number, jobs = EXAMPLE_JOBS): number {
    // Shares are whole percents: 0.55 * 20 must not become 11.000000000000002.
    return Math.max(1, Math.ceil((Math.round(share * 100) * jobs) / 100));
}

/** How long the example campaign takes, or null without a limit. */
export function campaignDuration(
    mps: number,
    recipients = EXAMPLE_RECIPIENTS,
): { unit: 'seconds' | 'minutes' | 'hours'; n: number } | null {
    if (!(mps > 0)) return null;
    const s = Math.ceil(recipients / mps);
    if (s < 120) return { unit: 'seconds', n: s };
    if (s < 7200) return { unit: 'minutes', n: Math.ceil(s / 60) };
    return { unit: 'hours', n: Math.ceil(s / 3600) };
}
