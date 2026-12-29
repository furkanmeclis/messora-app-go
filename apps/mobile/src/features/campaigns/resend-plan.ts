import type { Schemas } from '@/api/client';

export type ResendPlan = Schemas['CampaignResendPlan'];

const DAY = 24 * 3_600_000;
/** How far ahead the next try may be; the last date a day more. */
const HORIZON = 30 * DAY;
/** The API forgives the minute between choosing and saving. */
const SLACK = 60_000;

/** What campaigns do when nobody chose anything. */
export const DEFAULT_PLAN: ResendPlan = { mode: 'auto', attempts: 2 };

/** Only what the mode uses, as the API takes it. */
export function planBody(p: ResendPlan): ResendPlan {
    if (p.mode === 'off') return { mode: 'off' };
    return {
        mode: p.mode,
        ...(p.mode === 'at' ? { at: p.at ?? null } : {}),
        attempts: p.attempts === 1 ? 1 : 2,
        ...(p.until ? { until: p.until } : {}),
    };
}

/** Whether somebody planned anything other than the usual. */
export function isOwnPlan(p: ResendPlan | undefined): boolean {
    return !!p && (p.mode !== 'auto' || p.attempts === 1 || !!p.until);
}

/**
 * The earliest moment a plan may choose now: once only later tries are left,
 * when Meta's day is over for everybody who waits; otherwise a day from now
 * or from the start.
 */
export function earliestTry(
    progress: Schemas['CampaignProgress'] | undefined,
    startsAt?: Date,
    now = Date.now(),
): Date {
    if (progress?.resends_only && progress.retry_ready_at)
        return new Date(Math.max(now, Date.parse(progress.retry_ready_at)));
    return new Date(Math.max(now, startsAt?.getTime() ?? 0) + DAY);
}

/**
 * The fields that are wrong, by the API's rules: the next try is a day after
 * Meta put the message off at the earliest, the last date after it.
 */
export function planProblems(
    p: ResendPlan,
    earliest: Date,
): ('at' | 'until')[] {
    const out: ('at' | 'until')[] = [];
    if (p.mode === 'off') return out;
    const from = earliest.getTime();
    let first = from;
    if (p.mode === 'at') {
        const at = p.at ? Date.parse(p.at) : NaN;
        if (!(at >= from - SLACK && at <= from + HORIZON)) out.push('at');
        else first = at;
    }
    if (p.until) {
        const until = Date.parse(p.until);
        if (!(until > first && until <= from + HORIZON + DAY))
            out.push('until');
    }
    return out;
}
