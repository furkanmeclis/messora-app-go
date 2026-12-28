import type { Schemas } from './types';
import { formatDate, formatTime, type DisplayPrefs } from './format.ts';
import { utcToZoned } from './timezone.ts';

/**
 * A campaign's activity over time as the API's `series` gives it, ready for
 * a chart and its table. Everything reads the clock of `series.timezone`
 * (the workspace's), not the viewer's.
 */

export type ActivitySeries = Schemas['CampaignSeries'];
export type ActivityInterval = ActivitySeries['interval'];
export type ActivityRange = ActivitySeries['range'];
export const ACTIVITY_KEYS = [
    'sent',
    'delivered',
    'read',
    'replied',
    'failed',
] as const;
export type ActivityKey = (typeof ACTIVITY_KEYS)[number];
export type ActivityCounts = Record<ActivityKey, number>;
export type ActivityRow = ActivityCounts & { at: number; end: number };

/** What the panel asks the API for. */
export type ActivityQuery = {
    interval: ActivityInterval | 'auto';
    range: ActivityRange;
    from?: string;
    to?: string;
};

/**
 * What a campaign opens with: the first day, or the first hour when it was
 * sent within one (over a day that is a single peak).
 */
export function defaultActivity(c: {
    started_at?: string | null;
    finished_at?: string | null;
}): ActivityQuery {
    const quick =
        c.started_at &&
        c.finished_at &&
        Date.parse(c.finished_at) - Date.parse(c.started_at) <= 3_600_000;
    return { interval: 'auto', range: quick ? 'first_hour' : 'first_day' };
}

/**
 * One row per bucket. Cumulative rows add up from what happened before the
 * shown range, so the last one is the total up to there.
 */
export function activityRows(
    s: Pick<ActivitySeries, 'points' | 'before' | 'to'>,
    cumulative = false,
): ActivityRow[] {
    const sum: ActivityCounts = { ...s.before };
    return s.points.map((p, i) => {
        const row = {
            at: Date.parse(p.at),
            end: Date.parse(s.points[i + 1]?.at ?? s.to ?? p.at),
        } as ActivityRow;
        for (const k of ACTIVITY_KEYS) {
            sum[k] += p[k];
            row[k] = cumulative ? sum[k] : p[k];
        }
        return row;
    });
}

/** Rows for a step line: the last step gets its full width. */
export function stepRows(rows: ActivityRow[]): ActivityRow[] {
    const last = rows.at(-1);
    return last ? [...rows, { ...last, at: last.end }] : [];
}

/** What the shown range leaves out, before and after it. */
export function outsideRange(
    s: Pick<ActivitySeries, 'points' | 'before' | 'total'>,
): ActivityCounts {
    return Object.fromEntries(
        ACTIVITY_KEYS.map((k) => [
            k,
            s.total[k] - s.points.reduce((n, p) => n + p[k], 0),
        ]),
    ) as ActivityCounts;
}

const MINUTES = [1, 2, 5, 10, 15, 30, 60, 120, 180, 360, 720];

/**
 * Bucket starts to label on the axis, at most `max`: round times (every 5,
 * 15, 30 minutes …), whole days once those are too many.
 */
export function axisTicks(
    rows: Pick<ActivityRow, 'at'>[],
    zone: string,
    max: number,
): number[] {
    const wall = rows.map((r) => ({
        at: r.at,
        iso: utcToZoned(new Date(r.at), zone),
    }));
    const minute = (iso: string) =>
        Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));
    const spread = Math.max(1, max);
    if (wall.some((w) => !w.iso.endsWith('00:00')))
        for (const step of MINUTES) {
            const at = wall
                .filter((w) => minute(w.iso) % step === 0)
                .map((w) => w.at);
            if (at.length > 0 && at.length <= spread) return at;
        }
    // The first bucket of each day (midnight can be missing).
    const days = wall.flatMap((w, i) =>
        i === 0 || w.iso.slice(0, 10) !== wall[i - 1]!.iso.slice(0, 10)
            ? [i]
            : [],
    );
    // The rest of a day before whole ones leaves its label no room.
    const [, second, third = rows.length] = days;
    if (
        second !== undefined &&
        second < third - second &&
        second < rows.length / spread
    )
        days.shift();
    const every = Math.ceil(days.length / spread);
    return days.filter((_, i) => i % every === 0).map((i) => wall[i]!.at);
}

function shortDay(at: number, prefs: DisplayPrefs): string {
    return new Intl.DateTimeFormat(prefs.locale, {
        day: 'numeric',
        month: 'short',
        timeZone: prefs.timeZone,
    }).format(new Date(at));
}

/**
 * The axis labels: times, with the day only under the first one and where
 * it changes; days alone for daily buckets.
 */
export function axisLabels(
    ticks: number[],
    daily: boolean,
    prefs: DisplayPrefs,
): Map<number, { main: string; day: string | null }> {
    let before = '';
    return new Map(
        ticks.map((at) => {
            const day = shortDay(at, prefs);
            const changed = day !== before;
            before = day;
            return [
                at,
                daily
                    ? { main: day, day: null }
                    : {
                          main: formatTime(new Date(at).toISOString(), prefs),
                          day: changed ? day : null,
                      },
            ];
        }),
    );
}

/** "05.05.2026 10:05–10:10", or the day alone for daily buckets. */
export function bucketLabel(
    r: Pick<ActivityRow, 'at' | 'end'>,
    daily: boolean,
    prefs: DisplayPrefs,
): string {
    const at = new Date(r.at).toISOString();
    if (daily) return formatDate(at, prefs);
    return `${formatDate(at, prefs)} ${formatTime(at, prefs)}–${formatTime(new Date(r.end).toISOString(), prefs)}`;
}
