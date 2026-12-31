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
