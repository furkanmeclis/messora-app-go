import type { Schemas } from '@/api/client';
import type { Campaign } from '@/features/campaigns/model';
import { formatIn, toWall, type Wall } from '@/ui/date';
import type { Point } from '@/ui/charts';

/**
 * Pure helpers for the analytics: the campaigns of a period, what was sent
 * when, and one campaign's numbers, ready for the screen.
 */

export type Analytics = Schemas['CampaignAnalytics'];
export type BreakdownDimension = 'tag' | 'group' | 'segment' | 'contact_type';

export const DIMENSIONS: readonly BreakdownDimension[] = [
    'tag',
    'group',
    'segment',
    'contact_type',
];

/** Days the overview can look back. */
export const PERIODS = ['7', '30', '90'] as const;
export type Period = (typeof PERIODS)[number];

/** The metric's value by key (0 when absent). */
export function metricValue(
    a: Pick<Analytics, 'metrics'>,
    key: string,
): number {
    return a.metrics.find((m) => m.key === key)?.value ?? 0;
}

const DAY = 86_400_000;

/** Days since 1970 of a calendar day, to count days without clock changes. */
const dayNumber = (w: Wall) => Date.UTC(w.year, w.month - 1, w.day) / DAY;

/** The campaigns that started in the last `days` calendar days. */
export function startedWithin<T extends Pick<Campaign, 'started_at'>>(
    campaigns: readonly T[],
    days: number,
    zone: string,
    now = new Date(),
): T[] {
    const today = dayNumber(toWall(now, zone));
    return campaigns.filter(
        (c) =>
            c.started_at &&
            today - dayNumber(toWall(new Date(c.started_at), zone)) < days,
    );
}

/**
 * Messages sent by the day their campaign started; by week when there are
 * too many days for a phone's width.
 */
export function sentByStart(
    campaigns: readonly (Pick<Campaign, 'started_at'> & { sent: number })[],
    days: number,
    zone: string,
    intl: string,
    now = new Date(),
): Point[] {
    const size = days > 31 ? 7 : 1;
    const bins = Math.ceil(days / size);
    const today = dayNumber(toWall(now, zone));
    const values = new Array<number>(bins).fill(0);
    for (const c of campaigns) {
        if (!c.started_at) continue;
        const ago = today - dayNumber(toWall(new Date(c.started_at), zone));
        const i = bins - 1 - Math.floor(ago / size);
        if (i >= 0 && i < bins) values[i]! += c.sent;
    }
    const day = (n: number) =>
        formatIn(new Date(n * DAY), 'UTC', intl, {
            day: 'numeric',
            month: 'short',
        });
    return values.map((value, i) => {
        const last = today - (bins - 1 - i) * size;
        return {
            value,
            label:
                size === 1
                    ? day(last)
                    : `${day(last - size + 1)} – ${day(last)}`,
        };
    });
}

export const HOURLY = ['sent', 'delivered', 'read', 'replied'] as const;
export type HourlyMetric = (typeof HOURLY)[number];

/**
 * One measure of a campaign over time: hour by hour with the quiet hours in
 * between, or day by day when it went on for more than two days.
 */
export function overTime(
    hourly: Analytics['hourly'],
    key: HourlyMetric,
    zone: string,
    intl: string,
): Point[] {
    if (!hourly.length) return [];
    const HOUR = 3_600_000;
    const hours = new Map<number, number>();
    for (const h of hourly) {
        const at = Math.floor(new Date(h.hour).getTime() / HOUR);
        hours.set(at, (hours.get(at) ?? 0) + h[key]);
    }
    const from = Math.min(...hours.keys());
    const to = Math.max(...hours.keys());
    if (to - from < 48)
        return Array.from({ length: to - from + 1 }, (_, i) => ({
            value: hours.get(from + i) ?? 0,
            label: formatIn(new Date((from + i) * HOUR), zone, intl, {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
            }),
        }));
    const days = new Map<number, number>();
    for (const [h, v] of hours) {
        const d = dayNumber(toWall(new Date(h * HOUR), zone));
        days.set(d, (days.get(d) ?? 0) + v);
    }
    const first = Math.min(...days.keys());
    const last = Math.max(...days.keys());
    return Array.from({ length: last - first + 1 }, (_, i) => ({
        value: days.get(first + i) ?? 0,
        label: formatIn(new Date((first + i) * DAY), 'UTC', intl, {
            day: 'numeric',
            month: 'short',
        }),
    }));
}

/** The counts a forecast and the result can be compared by. */
export const FORECAST_METRICS = [
    'eligible',
    'sent',
    'delivered',
    'read',
    'replied',
    'opted_out',
] as const;
export type ForecastMetric = (typeof FORECAST_METRICS)[number];

export type ForecastRow = {
    metric: ForecastMetric;
    forecast: number;
    actual: number;
    deltaPct: number | null;
};

/** The comparable rows: people, with both sides known. */
export function forecastRows(
    metrics: Schemas['ForecastComparison'][],
): ForecastRow[] {
    return FORECAST_METRICS.flatMap((metric) => {
        const m = metrics.find((x) => x.metric === metric);
        return m && m.forecast !== null && m.actual !== null
            ? [
                  {
                      metric,
                      forecast: m.forecast,
                      actual: m.actual,
                      deltaPct: m.delta_pct,
                  },
              ]
            : [];
    });
}

/** A breakdown's groups, the biggest first. */
export function breakdownBars(buckets: Schemas['CampaignBreakdownBucket'][]): {
    key: string;
    label: string;
    recipients: number;
    readRatio: number | null;
    replyRatio: number | null;
}[] {
    return [...buckets]
        .sort((a, b) => b.recipients - a.recipients)
        .map((b) => ({
            key: b.key,
            label: b.label || b.key,
            recipients: b.recipients,
            readRatio: b.delivered > 0 ? b.read / b.delivered : null,
            replyRatio: b.delivered > 0 ? b.replied / b.delivered : null,
        }));
}

/**
 * What the AI cost, as the panel puts it: money for the company's own keys,
 * AI credits for Messora AI (its cost is not shown). Null without AI use.
 */
export function aiCostOf(rows: Analytics['ai_cost']): {
    own: { cost: string; currency: string }[];
    credits: number | null;
} | null {
    if (!rows.length) return null;
    const own = rows.flatMap((x) =>
        x.cost === null ? [] : [{ cost: x.cost, currency: x.currency }],
    );
    const credits = rows.reduce((s, x) => s + x.credits, 0);
    return { own, credits: credits > 0 || !own.length ? credits : null };
}
