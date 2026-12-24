import type { Schemas } from './types.ts';

/** The home dashboard's range of days, kept in the page's address. */

export type DashboardCard =
    'figures' | 'days' | 'numbers' | 'campaigns' | 'people';
export type Dashboard = Schemas['OpsDashboard'];
export type DashboardDay = Schemas['OpsDashboardDay'];

export const PRESETS = [
    'today',
    'yesterday',
    '7d',
    '30d',
    '90d',
    'month',
    'lastMonth',
] as const;
export type Preset = (typeof PRESETS)[number];
export const DEFAULT_PRESET: Preset = '7d';

/** Days as YYYY-MM-DD, both included. */
export type DayRange = { from: string; to: string };
export type Period = DayRange & { preset: Preset | null; compare: boolean };

export const MAX_DAYS = 366;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (day: string, n: number) =>
    iso(utc(day) + n * 86_400_000);

export const countDays = (r: DayRange) =>
    Math.round((utc(r.to) - utc(r.from)) / 86_400_000) + 1;

/** The same number of days just before. */
export function previousRange(r: DayRange): DayRange {
    const n = countDays(r);
    return { from: addDays(r.from, -n), to: addDays(r.to, -n) };
}

/** The days a preset means on `today` (the user's calendar). */
export function presetRange(preset: Preset, today: string): DayRange {
    const month = `${today.slice(0, 8)}01`;
    switch (preset) {
        case 'today':
            return { from: today, to: today };
        case 'yesterday': {
            const d = addDays(today, -1);
            return { from: d, to: d };
        }
        case '7d':
            return { from: addDays(today, -6), to: today };
        case '30d':
            return { from: addDays(today, -29), to: today };
        case '90d':
            return { from: addDays(today, -89), to: today };
        case 'month':
            return { from: month, to: today };
        case 'lastMonth': {
            const to = addDays(month, -1);
            return { from: `${to.slice(0, 8)}01`, to };
        }
    }
}

const valid = (d: string | null): d is string =>
    !!d && DATE.test(d) && !Number.isNaN(utc(d)) && iso(utc(d)) === d;

/** Reads the address; anything unknown falls back to the last 7 days. */
export function readPeriod(q: URLSearchParams, today: string): Period {
    const compare = q.get('compare') !== '0';
    const from = q.get('from');
    let to = q.get('to');
    if (valid(from) && valid(to)) {
        if (to > today) to = today;
        const r = { from, to };
        if (from <= to && countDays(r) <= MAX_DAYS)
            return { ...r, preset: null, compare };
    }
    const preset = PRESETS.find((p) => p === q.get('period')) ?? DEFAULT_PRESET;
    return { ...presetRange(preset, today), preset, compare };
}

/** Writes a choice into the address; defaults leave no trace. */
export function writePeriod(
    q: URLSearchParams,
    p: { preset: Preset | null; range: DayRange; compare: boolean },
): URLSearchParams {
    const out = new URLSearchParams(q);
    for (const k of ['period', 'from', 'to', 'compare']) out.delete(k);
    if (!p.preset) {
        out.set('from', p.range.from);
        out.set('to', p.range.to);
    } else if (p.preset !== DEFAULT_PRESET) out.set('period', p.preset);
    if (!p.compare) out.set('compare', '0');
    return out;
}

/** One bar of the trend: a day, or a week of a long range. */
export type TrendPoint = {
    from: string;
    to: string;
    value: number;
    previous: number;
};

/** Longer ranges are drawn by the week. */
export const DAILY_UP_TO = 62;

export function trendPoints(
    days: readonly DashboardDay[],
    of: 'inbound' | 'outbound',
): TrendPoint[] {
    const step = days.length > DAILY_UP_TO ? 7 : 1;
    const out: TrendPoint[] = [];
    for (let i = 0; i < days.length; i += step) {
        const part = days.slice(i, i + step);
        const sum = (f: (d: DashboardDay) => number) =>
            part.reduce((n, d) => n + f(d), 0);
        out.push({
            from: part[0]!.date,
            to: part.at(-1)!.date,
            value: sum((d) => d[of]),
            previous: sum((d) => d[`previous_${of}`]),
        });
    }
    return out;
}

export type Slice = { id: string; label: string; value: number };

/** The largest `max` parts of a whole and the rest as one. */
export function topSlices(
    list: readonly Slice[],
    max: number,
    rest: string,
): Slice[] {
    const sorted = list
        .filter((s) => s.value > 0)
        .sort((a, b) => b.value - a.value);
    if (sorted.length <= max) return sorted;
    return [
        ...sorted.slice(0, max),
        {
            id: 'rest',
            label: rest,
            value: sorted.slice(max).reduce((n, s) => n + s.value, 0),
        },
    ];
}
