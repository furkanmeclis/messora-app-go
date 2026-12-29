import { utcToZoned, zonedToUtc } from './timezone.ts';

/** The API's CampaignResendPlan. */
export type ResendPlan = {
    mode: 'auto' | 'at' | 'off';
    at?: string | null;
    attempts?: number;
    until?: string | null;
};

/** The plan as a form holds it: wall-clock times in the person's zone. */
export type ResendPlanValues = {
    mode: ResendPlan['mode'];
    at: string;
    attempts: '1' | '2';
    until: string;
    hasUntil: boolean;
};

export type ResendPlanIssue = { field: 'at' | 'until'; at: Date | null } & {
    kind: 'choose' | 'early' | 'late' | 'untilEarly';
};

export const RESEND_DAY = 24 * 3_600_000;
/** How far ahead the next try may be; the last date a day more. */
const HORIZON = 30 * RESEND_DAY;
/** The API forgives the minute between choosing and saving. */
const SLACK = 60_000;

export const defaultPlan: ResendPlanValues = {
    mode: 'auto',
    at: '',
    attempts: '2',
    until: '',
    hasUntil: false,
};

export function planValues(
    p: ResendPlan | undefined | null,
    timeZone: string,
): ResendPlanValues {
    if (!p) return defaultPlan;
    return {
        mode: p.mode,
        at: p.at ? utcToZoned(p.at, timeZone) : '',
        attempts: p.attempts === 1 ? '1' : '2',
        until: p.until ? utcToZoned(p.until, timeZone) : '',
        hasUntil: !!p.until,
    };
}

/** What the API gets; only what the mode uses. */
export function planInput(v: ResendPlanValues, timeZone: string): ResendPlan {
    const iso = (s: string) => zonedToUtc(s, timeZone)?.toISOString() ?? null;
    if (v.mode === 'off') return { mode: 'off' };
    return {
        mode: v.mode,
        ...(v.mode === 'at' ? { at: iso(v.at) } : {}),
        attempts: Number(v.attempts),
        ...(v.hasUntil ? { until: iso(v.until) } : {}),
    };
}

/**
 * What is wrong with the values, by the API's rules: the next try is a day
 * after Meta put the message off at the earliest, the last date after it.
 */
export function planIssues(
    v: ResendPlanValues,
    timeZone: string,
    earliest: Date,
): ResendPlanIssue[] {
    const out: ResendPlanIssue[] = [];
    if (v.mode === 'off') return out;
    const limit = earliest.getTime() + HORIZON;
    let first = earliest;
    if (v.mode === 'at') {
        const at = zonedToUtc(v.at, timeZone);
        if (!at) out.push({ field: 'at', kind: 'choose', at: null });
        else {
            first = at;
            if (at.getTime() < earliest.getTime() - SLACK)
                out.push({ field: 'at', kind: 'early', at: earliest });
            else if (at.getTime() > limit)
                out.push({ field: 'at', kind: 'late', at: new Date(limit) });
        }
    }
    if (v.hasUntil) {
        const until = zonedToUtc(v.until, timeZone);
        const last = limit + RESEND_DAY;
        if (!until) out.push({ field: 'until', kind: 'choose', at: null });
        else if (until <= first)
            out.push({ field: 'until', kind: 'untilEarly', at: first });
        else if (until.getTime() > last)
            out.push({ field: 'until', kind: 'late', at: new Date(last) });
    }
    return out;
}

/**
 * The earliest moment a plan may choose now: once only later tries are left,
 * when Meta's day is over for everybody who waits; otherwise a day from now
 * or from the start.
 */
export function earliestTry(
    progress:
        | { resends_only: boolean; retry_ready_at?: string | null }
        | undefined
        | null,
    startsAt?: Date | null,
    now = Date.now(),
): Date {
    if (progress?.resends_only && progress.retry_ready_at)
        return new Date(Math.max(now, Date.parse(progress.retry_ready_at)));
    return new Date(Math.max(now, startsAt?.getTime() ?? 0) + RESEND_DAY);
}

/** The next whole minute: pickers have no seconds. */
export function upToMinute(at: Date): Date {
    return new Date(Math.ceil(at.getTime() / 60_000) * 60_000);
}
