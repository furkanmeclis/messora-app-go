/**
 * Workspace quiet hours (Settings → Quiet hours): day order, time slots
 * and the status line of the next window. Pure: unit-tested.
 */

export type QuietDay = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

/** Monday first. */
export const QUIET_DAYS: QuietDay[] = [
    'mon',
    'tue',
    'wed',
    'thu',
    'fri',
    'sat',
    'sun',
];

/** Half-hour slots of a day ("00:00" … "23:30"). */
export const TIME_SLOTS = Array.from(
    { length: 48 },
    (_, i) =>
        `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`,
);

/** The slots plus a stored value that is not on the half hour. */
export function slotsWith(v: string): string[] {
    return TIME_SLOTS.includes(v) ? TIME_SLOTS : [...TIME_SLOTS, v].sort();
}

/** Localized short weekday names, Monday first. */
export function dayLabels(locale: string): Record<QuietDay, string> {
    const f = new Intl.DateTimeFormat(locale, {
        weekday: 'short',
        timeZone: 'UTC',
    });
    // 2024-01-01 was a Monday.
    return Object.fromEntries(
        QUIET_DAYS.map((d, i) => [d, f.format(Date.UTC(2024, 0, 1 + i))]),
    ) as Record<QuietDay, string>;
}

/** Days in Monday-first order, without duplicates. */
export function sortDays(days: QuietDay[]): QuietDay[] {
    return QUIET_DAYS.filter((d) => days.includes(d));
}

/** Whether a window from start to end crosses midnight. */
export function isOvernight(start: string, end: string): boolean {
    return end < start;
}

export type QuietStatus =
    | { kind: 'off' }
    | { kind: 'none' }
    | { kind: 'active'; end: string }
    | { kind: 'next'; start: string; end: string };

function formatter(locale: string, timeZone: string): Intl.DateTimeFormat {
    const opts: Intl.DateTimeFormatOptions = {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    };
    try {
        return new Intl.DateTimeFormat(locale, { ...opts, timeZone });
    } catch {
        return new Intl.DateTimeFormat(locale, opts);
    }
}

/** The status line of the server's quiet hours, in the workspace time zone. */
export function quietStatus(
    q: {
        enabled: boolean;
        active: boolean;
        time_zone: string;
        next_window?: { start: string; end: string };
    },
    locale: string,
): QuietStatus {
    if (!q.enabled) return { kind: 'off' };
    if (!q.next_window) return { kind: 'none' };
    const f = formatter(locale, q.time_zone);
    const end = f.format(new Date(q.next_window.end));
    if (q.active) return { kind: 'active', end };
    return {
        kind: 'next',
        start: f.format(new Date(q.next_window.start)),
        end,
    };
}
