import type { SummaryBefore } from '@/features/assistant/newer';

import type { Run } from './logic';

/*
 * A night summary against the ones before it, as in the panel
 * (apps/web/src/lib/routines.ts). Pure. An older server sends no earlier
 * ones: then nothing is compared.
 */
export type Summary = NonNullable<Run['summary']> & {
    /** Oldest first. */
    before?: SummaryBefore[];
};

const HOUR = 3_600_000;
const span = (p: { from: string; to: string }) =>
    Date.parse(p.to) - Date.parse(p.from);

/**
 * A figure in the summaries before this one and in this one, oldest first,
 * and its change since the last. One that is left out was 0. Null without
 * an earlier summary.
 */
export function comparedWith(
    s: Summary,
    key: string,
): { counts: number[]; change: number } | null {
    const before = s.before ?? [];
    if (before.length === 0) return null;
    const counts = [...before, s].map(
        (x) => x.items.find((i) => i.key === key)?.count ?? 0,
    );
    return { counts, change: counts.at(-1)! - counts.at(-2)! };
}

/** More is worse, but for Ora's answers, which are neither. */
export function changeTone(
    key: string,
    change: number,
): 'better' | 'worse' | 'neither' {
    if (change === 0 || key === 'ai_replies') return 'neither';
    return change > 0 ? 'worse' : 'better';
}

/** Whether the summary before is yesterday's: both cover a day, a day apart. */
export function sinceYesterday(s: Summary): boolean {
    const last = s.before?.at(-1);
    const aDay = (ms: number) => Math.abs(ms - 24 * HOUR) <= 2 * HOUR;
    return (
        !!last &&
        aDay(span(s)) &&
        aDay(span(last)) &&
        aDay(Date.parse(s.to) - Date.parse(last.to))
    );
}

/** Whether compared summaries cover different lengths of time. */
export const unevenPeriods = (s: Summary): boolean =>
    (s.before ?? []).some((p) => Math.abs(span(p) - span(s)) > 2 * HOUR);

/** Ora's comment: its first sentence, and the rest. */
export function splitComment(comment: string): [string, string] {
    const text = comment.trim();
    const end = /[.!?…]+(?=\s|$)/.exec(text);
    if (!end) return [text, ''];
    const at = end.index + end[0].length;
    return [text.slice(0, at), text.slice(at).trim()];
}
