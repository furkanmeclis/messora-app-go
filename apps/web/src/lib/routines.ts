import type { MessageKey } from '../i18n/translate.ts';
import type { Schemas } from './types.ts';

/**
 * What Ora does by itself (docs/ASSISTANT.md "Ora's own work"), as the pages
 * show it. Pure: unit-tested.
 */
export type Routine = Schemas['AssistantRoutine'];
export type RoutineRun = Schemas['AssistantRoutineRun'];
export type RoutineKind = Schemas['AssistantRoutineKind'];
export type Weekday = Schemas['AssistantWeekday'];

export const WEEKDAYS = [
    'mon',
    'tue',
    'wed',
    'thu',
    'fri',
    'sat',
    'sun',
] as const satisfies readonly Weekday[];

/** The day's name in the reader's language. */
export function dayName(
    day: Weekday,
    locale: string,
    style: 'long' | 'short' = 'long',
): string {
    // 5 January 2026 is a Monday.
    const at = new Date(Date.UTC(2026, 0, 5 + WEEKDAYS.indexOf(day)));
    return new Intl.DateTimeFormat(locale, {
        weekday: style,
        timeZone: 'UTC',
    }).format(at);
}

/** Which words say a set of days: every day, weekdays, or their names. */
export function daysKey(days: readonly Weekday[]): MessageKey | null {
    const has = (d: Weekday) => days.includes(d);
    if (WEEKDAYS.every(has)) return 'routines.everyDay';
    if (WEEKDAYS.every((d) => has(d) === (d !== 'sat' && d !== 'sun')))
        return 'routines.weekdays';
    return null;
}

export const inOrder = (days: readonly Weekday[]) =>
    WEEKDAYS.filter((d) => days.includes(d));

/** Every quarter of an hour, and a stored time in between. */
export function timesWith(time: string): string[] {
    const two = (n: number) => String(n).padStart(2, '0');
    const all = Array.from(
        { length: 96 },
        (_, i) => `${two(Math.floor(i / 4))}:${two((i % 4) * 15)}`,
    );
    return all.includes(time) ? all : [...all, time].sort();
}

/** About how many credits it uses in a month (null: not known). */
export function monthly(
    perRun: number | null | undefined,
    days: number,
): number | null {
    if (perRun === null || perRun === undefined) return null;
    const n = (perRun * days * 365) / 7 / 12;
    return n >= 10 ? Math.round(n) : Math.round(n * 10) / 10;
}

const ITEMS = [
    'waiting',
    'unanswered',
    'handovers',
    'team_silent',
    'ai_replies',
] as const;

/** The words of a summary's figure; null for one this panel does not know. */
export function itemKey(key: string): MessageKey | null {
    return (ITEMS as readonly string[]).includes(key)
        ? (`routines.items.${key}` as MessageKey)
        : null;
}

type Summary = Schemas['AssistantNightSummary'];
type Period = { from: string; to: string };

const HOUR = 3_600_000;
const span = (p: Period) => Date.parse(p.to) - Date.parse(p.from);

/**
 * What a figure of a summary was before: the counts of the last summaries,
 * oldest first and this one last, and the difference to the one before. A
 * figure a summary does not name was 0. Null without an earlier summary.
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

/** Whether more of a figure is worse; the AI's answers are neither. */
export const moreIsWorse = (key: string) => key !== 'ai_replies';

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

/**
 * Whether the compared summaries cover the same length of time: 'last' when
 * the one before differs, 'older' when only earlier ones do. An hour or two
 * is the change of the clocks.
 */
export function unevenPeriods(s: Summary): 'last' | 'older' | null {
    const before = s.before ?? [];
    const differs = (p: Period) => Math.abs(span(p) - span(s)) > 2 * HOUR;
    if (before.length === 0) return null;
    if (differs(before.at(-1)!)) return 'last';
    return before.some(differs) ? 'older' : null;
}

/** How long a period is, in words: "3 days", "24 hours", "40 minutes". */
export function spanWords(p: Period, locale: string): string {
    const ms = span(p);
    const say = (n: number, unit: 'day' | 'hour' | 'minute') =>
        new Intl.NumberFormat(locale, {
            style: 'unit',
            unit,
            unitDisplay: 'long',
        }).format(n);
    if (ms >= 36 * HOUR) return say(Math.round(ms / (24 * HOUR)), 'day');
    if (ms >= HOUR) return say(Math.round(ms / HOUR), 'hour');
    return say(Math.max(1, Math.round(ms / 60_000)), 'minute');
}

/** Ora's comment: its first sentence, and what it suggests. */
export function splitComment(comment: string): [string, string] {
    const text = comment.trim();
    const end = /[.!?…]+(?=\s|$)/.exec(text);
    if (!end) return [text, ''];
    const at = end.index + end[0].length;
    return [text.slice(0, at), text.slice(at).trim()];
}

const REASONS = [
    'AI_CREDITS_LOW',
    'AI_CREDITS_EXHAUSTED',
    'AI_DISABLED',
    'ASSISTANT_NOT_CONFIGURED',
    'NOT_IN_PLAN',
    'READ_ONLY',
    'NO_ACCESS',
    'LOST',
] as const;

/** Why a run did not do its work, in words. */
export function runReason(run: Pick<RoutineRun, 'status' | 'error_code'>) {
    if (run.status === 'missed') return 'routines.why.missed' as const;
    if (run.status !== 'skipped' && run.status !== 'failed') return null;
    const code = REASONS.find((r) => r === run.error_code);
    return `routines.why.${code ?? 'other'}` as MessageKey;
}

/** Whether a run goes on: the page looks again until it ended. */
export const goingOn = (run: Pick<RoutineRun, 'status'> | null | undefined) =>
    run?.status === 'queued' || run?.status === 'running';

export type Piece = { text: string; added: boolean };

/**
 * Two texts by lines: what the new one adds is marked, and removed says
 * whether something of the old one is gone. Enough for a text that somebody
 * adds to; no general diff.
 */
export function addedLines(
    before: string,
    after: string,
): { pieces: Piece[]; removed: string[] } {
    const a = before.split('\n');
    const b = after.split('\n');
    let start = 0;
    while (start < a.length && start < b.length && a[start] === b[start])
        start++;
    let end = 0;
    while (
        end < a.length - start &&
        end < b.length - start &&
        a[a.length - 1 - end] === b[b.length - 1 - end]
    )
        end++;
    const pieces: Piece[] = [];
    const push = (lines: string[], added: boolean) => {
        if (lines.length > 0) pieces.push({ text: lines.join('\n'), added });
    };
    push(b.slice(0, start), false);
    push(b.slice(start, b.length - end), true);
    push(b.slice(b.length - end), false);
    return {
        pieces,
        removed: a
            .slice(start, a.length - end)
            .filter((line) => line.trim() !== ''),
    };
}

/** How long a member is away before Ora greets them. */
export const AWAY_MS = 30 * 60 * 1000;

/** Whether somebody who was last here then comes back from a break. */
export function cameBack(last: number | null, now: number): boolean {
    return last !== null && now - last >= AWAY_MS;
}

/** The longest preference (the server's limit), in characters. */
export const MAX_MEMORY = 300;

/** Characters as the server counts them: an emoji is not two. */
export const lengthOf = (text: string) => [...text].length;

/** What a greeting calls somebody. */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? '';

/** Whether a change that waits is a campaign's. */
export const aboutCampaign = (tool: string | undefined) =>
    /(^|_)campaign(_|$)/.test(tool ?? '');
