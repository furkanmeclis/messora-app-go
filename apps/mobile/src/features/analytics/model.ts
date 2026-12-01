import type { Schemas } from '@/api/client';
import type { Point, Segment, Tone } from '@/ui/charts';

/**
 * Pure helpers for the campaign analysis center (the panel's analysis
 * tab): the funnel, the reach classes, the hourly series and the forecast
 * comparison, ready for the chart kit.
 */

export type Analytics = Schemas['CampaignAnalytics'];
export type Metric = Analytics['metrics'][number];
export type BreakdownDimension = 'tag' | 'group' | 'segment' | 'contact_type';

export const DIMENSIONS: readonly BreakdownDimension[] = [
    'tag',
    'group',
    'segment',
    'contact_type',
];

/** The metric's value by key (0 when absent). */
export function metricValue(
    a: Pick<Analytics, 'metrics'>,
    key: string,
): number {
    return a.metrics.find((m) => m.key === key)?.value ?? 0;
}

/** Disjoint funnel stages: read ⊂ delivered ⊂ sent, plus failed and pending. */
export function funnelSegments(
    a: Pick<Analytics, 'metrics'>,
    label: (key: string) => string,
): Segment[] {
    const sent = metricValue(a, 'sent');
    const delivered = Math.min(metricValue(a, 'delivered'), sent);
    const read = Math.min(metricValue(a, 'read'), delivered);
    const out: Segment[] = [
        { label: label('read'), value: read, tone: 'success' },
        { label: label('delivered'), value: delivered - read, tone: 'primary' },
        { label: label('sent'), value: sent - delivered, tone: 'ai' },
        {
            label: label('failed'),
            value: metricValue(a, 'failed'),
            tone: 'danger',
        },
        {
            label: label('pending'),
            value: metricValue(a, 'pending'),
            tone: 'textMuted',
        },
    ];
    return out.filter((s) => s.value > 0);
}

export function reactionSegments(
    a: Pick<Analytics, 'metrics'>,
    label: (key: string) => string,
): Segment[] {
    const rows: [string, Tone][] = [
        ['positive', 'success'],
        ['neutral', 'primary'],
        ['negative', 'warning'],
        ['opted_out', 'danger'],
    ];
    return rows
        .map(([k, tone]) => ({
            label: label(k),
            value: metricValue(a, k),
            tone,
        }))
        .filter((s) => s.value > 0);
}

const CLASS_TONE: Record<string, Tone> = {
    reached: 'success',
    temporary: 'warning',
    ecosystem_limit: 'warning',
    rejected_by_meta: 'danger',
    undeliverable: 'danger',
    permanent: 'danger',
    user_stopped_marketing: 'danger',
    blocked_by_consent: 'textMuted',
    never_sent: 'textMuted',
};

/** Who was reached and why not, biggest first. */
export function reachSegments(
    classes: Record<string, number>,
    label: (key: string) => string,
): Segment[] {
    return Object.entries(classes)
        .filter(([, v]) => v > 0)
        .sort((x, y) => y[1] - x[1])
        .map(([k, v]) => ({
            label: label(k),
            value: v,
            tone: CLASS_TONE[k] ?? 'textMuted',
        }));
}

/** The hourly series for a line chart, labelled with local hours. */
export function hourlySeries(
    hourly: Analytics['hourly'],
    intl: string,
): Record<'sent' | 'delivered' | 'read' | 'replied', Point[]> {
    const fmt = new Intl.DateTimeFormat(intl, {
        hour: '2-digit',
        minute: '2-digit',
    });
    const sorted = [...hourly].sort((a, b) => a.hour.localeCompare(b.hour));
    const pick = (k: 'sent' | 'delivered' | 'read' | 'replied') =>
        sorted.map((h) => ({
            label: fmt.format(new Date(h.hour)),
            value: h[k],
        }));
    return {
        sent: pick('sent'),
        delivered: pick('delivered'),
        read: pick('read'),
        replied: pick('replied'),
    };
}

export type ForecastRow = {
    metric: string;
    forecast: number | null;
    actual: number | null;
    deltaPct: number | null;
};

/** The comparison rows that have both sides, in the API's order. */
export function forecastRows(
    metrics: Schemas['ForecastComparison'][],
): ForecastRow[] {
    return metrics
        .filter((m) => m.forecast !== null || m.actual !== null)
        .map((m) => ({
            metric: m.metric,
            forecast: m.forecast,
            actual: m.actual,
            deltaPct: m.delta_pct,
        }));
}

/** Bars of a breakdown, by recipients, as (label, share read). */
export function breakdownBars(buckets: Schemas['CampaignBreakdownBucket'][]): {
    key: string;
    label: string;
    recipients: number;
    readRatio: number;
    replyRatio: number;
}[] {
    return [...buckets]
        .sort((a, b) => b.recipients - a.recipients)
        .map((b) => ({
            key: b.key,
            label: b.label || b.key,
            recipients: b.recipients,
            readRatio: b.delivered > 0 ? b.read / b.delivered : 0,
            replyRatio: b.delivered > 0 ? b.replied / b.delivered : 0,
        }));
}
