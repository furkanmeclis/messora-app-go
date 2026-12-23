/**
 * The period of the admin panel's dashboards (home, revenue summary), kept
 * in the page's address: ?period=<preset> or ?from=…&to=…, and
 * ?compare=off. Days are the platform's (Europe/Istanbul). Pure.
 */

export const PERIODS = [
    'today',
    '7d',
    '30d',
    '90d',
    'month',
    'last-month',
    'year',
] as const;
export type PeriodPreset = (typeof PERIODS)[number];

const DEFAULT: PeriodPreset = '30d';
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** The longest range the API accepts, in days. */
const MAX_DAYS = 731;

const at = (day: string) => Date.parse(`${day}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const shift = (day: string, n: number) => iso(at(day) + n * 86_400_000);
const isDay = (v: string | undefined): v is string =>
    !!v && DAY.test(v) && !Number.isNaN(at(v)) && iso(at(v)) === v;

export type Period = {
    from: string;
    to: string;
    days: number;
    /** The same number of days right before. */
    previousFrom: string;
    previousTo: string;
    preset: PeriodPreset | 'custom';
    compare: boolean;
    /** The API's query. */
    query: string;
};

/** The first and last day of a preset. */
export function presetRange(
    preset: PeriodPreset,
    today: string,
): { from: string; to: string } {
    const month = `${today.slice(0, 7)}-01`;
    switch (preset) {
        case 'today':
            return { from: today, to: today };
        case '7d':
            return { from: shift(today, -6), to: today };
        case '30d':
            return { from: shift(today, -29), to: today };
        case '90d':
            return { from: shift(today, -89), to: today };
        case 'month':
            return { from: month, to: today };
        case 'last-month': {
            const last = shift(month, -1);
            return { from: `${last.slice(0, 7)}-01`, to: last };
        }
        case 'year':
            return { from: `${today.slice(0, 4)}-01-01`, to: today };
    }
}

/** The period the address asks for; anything odd is the last 30 days. */
export function resolvePeriod(
    sp: { period?: string; from?: string; to?: string; compare?: string },
    today: string,
): Period {
    let preset: Period['preset'] =
        PERIODS.find((p) => p === sp.period) ?? DEFAULT;
    let range = presetRange(preset, today);
    if (isDay(sp.from) && isDay(sp.to)) {
        const to = sp.to > today ? today : sp.to;
        const days = (at(to) - at(sp.from)) / 86_400_000 + 1;
        if (days >= 1 && days <= MAX_DAYS) {
            preset = 'custom';
            range = { from: sp.from, to };
        }
    }
    const days = (at(range.to) - at(range.from)) / 86_400_000 + 1;
    return {
        ...range,
        days,
        previousFrom: shift(range.from, -days),
        previousTo: shift(range.from, -1),
        preset,
        compare: sp.compare !== 'off',
        query: `?from=${range.from}&to=${range.to}`,
    };
}

/** From this many days on, a trend chart adds the days up per week. */
const WEEKLY_FROM = 120;

export type TrendPoint = {
    date: string;
    value: number;
    previousDate: string;
    previous: number;
};

/**
 * A chart's points: each day beside its counterpart in the period before,
 * added up per seven days when the period is long.
 */
export function trendPoints<D extends { date: string }>(
    now: D[],
    before: D[],
    value: (d: D) => number,
): { points: TrendPoint[]; weekly: boolean } {
    const weekly = now.length >= WEEKLY_FROM;
    const step = weekly ? 7 : 1;
    const points: TrendPoint[] = [];
    for (let i = 0; i < now.length; i += step) {
        const sum = (list: D[]) =>
            list.slice(i, i + step).reduce((n, d) => n + value(d), 0);
        points.push({
            date: now[i]!.date,
            value: sum(now),
            previousDate: before[i]?.date ?? '',
            previous: sum(before),
        });
    }
    return { points, weekly };
}
