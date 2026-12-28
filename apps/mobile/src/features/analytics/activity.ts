import type { Schemas } from '@/api/client';
import { formatIn, toWall } from '@/ui/date';

/**
 * A campaign's activity over time as the API's `series` gives it, ready for
 * the chart. Everything reads the clock of `series.timezone` (the
 * workspace's), as the panel does.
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

/** What the app asks the API for. */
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
export function defaultActivity(c?: {
    started_at?: string | null;
    finished_at?: string | null;
}): ActivityQuery {
    const quick =
        c?.started_at &&
        c.finished_at &&
        Date.parse(c.finished_at) - Date.parse(c.started_at) <= 3_600_000;
    return { interval: 'auto', range: quick ? 'first_hour' : 'first_day' };
}

/**
 * One row per interval. Cumulative rows add up from what happened before
 * the shown range.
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

const ALL: readonly ActivityInterval[] = ['1m', '5m', '10m', '30m', '1h', '1d'];

/**
 * The intervals to offer: those that suit the range and leave each step
 * wide enough to touch, and the chosen one in any case.
 */
export function intervalChoices(
    s: Pick<ActivitySeries, 'intervals'>,
    chosen: ActivityQuery['interval'],
    maxPoints: number,
): ActivityInterval[] {
    return ALL.filter(
        (v) =>
            v === chosen ||
            s.intervals.some((x) => x.interval === v && x.points <= maxPoints),
    );
}

const MINUTES = [1, 2, 5, 10, 15, 30, 60, 120, 180, 360, 720];

export type AxisTick = {
    /** The row the label belongs to. */
    index: number;
    main: string;
    /** The day, under the first time and where it changes. */
    day: string | null;
};

/**
 * Labels under the axis, at most `max`: round times (every 5, 15, 30
 * minutes …), whole days once those are too many.
 */
export function axisTicks(
    rows: Pick<ActivityRow, 'at'>[],
    daily: boolean,
    max: number,
    zone: string,
    intl: string,
): AxisTick[] {
    const wall = rows.map((r) => {
        const w = toWall(new Date(r.at), zone);
        return {
            minute: w.hour * 60 + w.minute,
            day: `${w.year}-${w.month}-${w.day}`,
        };
    });
    const at = (() => {
        const all = wall.map((_, i) => i);
        if (!daily)
            for (const step of MINUTES) {
                const fit = all.filter((i) => wall[i]!.minute % step === 0);
                if (fit.length > 0 && fit.length <= max) return fit;
            }
        // The first interval of each day (midnight can be missing).
        const days = all.filter(
            (i) => i === 0 || wall[i]!.day !== wall[i - 1]!.day,
        );
        // The rest of a day before whole ones leaves its label no room.
        const [, second, third = rows.length] = days;
        if (
            second !== undefined &&
            second < third - second &&
            second < rows.length / max
        )
            days.shift();
        const every = Math.ceil(days.length / Math.max(1, max));
        return days.filter((_, i) => i % every === 0);
    })();
    let before = '';
    return at.map((index) => {
        const d = new Date(rows[index]!.at);
        const day = shortDay(d, zone, intl);
        if (daily) return { index, main: day, day: null };
        const changed = wall[index]!.day !== before;
        before = wall[index]!.day;
        return {
            index,
            main: clock(d, zone, intl),
            day: changed ? day : null,
        };
    });
}

const shortDay = (d: Date, zone: string, intl: string) =>
    formatIn(d, zone, intl, { day: 'numeric', month: 'short' });
const clock = (d: Date, zone: string, intl: string) =>
    formatIn(d, zone, intl, { hour: '2-digit', minute: '2-digit' });

/** "5 May 10:05–10:10", or the day alone for daily intervals. */
export function rowLabel(
    r: Pick<ActivityRow, 'at' | 'end'>,
    daily: boolean,
    zone: string,
    intl: string,
): string {
    const at = new Date(r.at);
    const day = shortDay(at, zone, intl);
    return daily
        ? day
        : `${day} ${clock(at, zone, intl)}–${clock(new Date(r.end), zone, intl)}`;
}
