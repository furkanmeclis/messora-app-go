'use client';

import { useEffect, useState } from 'react';
import { CalendarClock, Gauge, Receipt, TrendingUp } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Spinner } from '@/components/ui/spinner';
import { useNumbers, useT } from '@/i18n/client';
import { assumedLimit } from '@/i18n/meta-terms';
import type { ActionResult, Schemas, Template } from '@/lib/types';
import { forecastAction, type CampaignForecast } from './analytics-actions';
import { SourceBadge } from './[id]/analysis';
import { costText, formatDuration, formatRate } from './campaign-ui';
import { categoryLabel } from './category';

/** The quick reply button texts of a template (keys of a reaction map). */
export function quickRepliesOf(t: Template): string[] {
    const out: string[] = [];
    for (const c of t.components) {
        const buttons = (c as { buttons?: { type?: string; text?: string }[] })
            .buttons;
        for (const b of buttons ?? []) {
            if (b.type?.toUpperCase() === 'QUICK_REPLY' && b.text)
                out.push(b.text);
        }
    }
    return out;
}

type ForecastInput = Schemas['CampaignForecastRequest'];
type ForecastResult = ActionResult<CampaignForecast> | undefined;

/** The forecast of a campaign that has not started; null = none wanted. */
export function useForecast(input: ForecastInput | null): ForecastResult {
    const key = input ? JSON.stringify(input) : '';
    const [result, setResult] = useState<{
        key: string;
        r: ActionResult<CampaignForecast>;
    } | null>(null);
    useEffect(() => {
        if (!key) return;
        let cancelled = false;
        const id = setTimeout(() => {
            forecastAction(JSON.parse(key) as ForecastInput).then((r) => {
                if (!cancelled) setResult({ key, r });
            });
        }, 300);
        return () => {
            cancelled = true;
            clearTimeout(id);
        };
    }, [key]);
    return key && result?.key === key ? result.r : undefined;
}

/** The template category a forecast was made for, as Meta writes it. */
export function forecastCategory(r: ForecastResult): string | undefined {
    return r?.ok ? r.data.category.toUpperCase() : undefined;
}

/** What starting or scheduling means: how many people, at what cost. */
export function StartFacts({ result }: { result: ForecastResult }) {
    const t = useT();
    const numbers = useNumbers();
    const f = result?.ok ? result.data : null;
    const none = result ? t('campaigns.wizard.facts.unavailable') : <Spinner />;
    return (
        <dl
            className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg border p-3 text-sm"
            data-testid="start-facts"
        >
            <dt className="text-muted-foreground">
                {t('campaigns.wizard.facts.recipients')}
            </dt>
            <dd className="font-medium tabular-nums">
                {f ? numbers.number(f.eligible) : none}
            </dd>
            <dt className="text-muted-foreground">
                {t('campaigns.category.category')}
            </dt>
            <dd className="font-medium" data-testid="start-category">
                {f ? categoryLabel(t, f.category) : none}
            </dd>
            <dt className="text-muted-foreground">
                {t('analytics.forecast.cost')}
            </dt>
            <dd className="font-medium tabular-nums">
                {f ? <ForecastCost cost={f.cost} /> : none}
            </dd>
        </dl>
    );
}

/** The estimated cost and how many recipients have no price. */
function ForecastCost({ cost }: { cost: CampaignForecast['cost'] }) {
    const t = useT();
    const numbers = useNumbers();
    return (
        <>
            {costText(t, numbers, {
                amount: cost.amount,
                currency: cost.currency,
                priced: cost.priced + cost.free,
                unpriced: cost.not_in_rate_card,
            })}
            {cost.not_in_rate_card > 0 && (
                <span className="block text-xs font-normal text-amber-600 dark:text-amber-400">
                    {t('analytics.forecast.notInRateCard', {
                        count: cost.not_in_rate_card,
                    })}
                </span>
            )}
        </>
    );
}

/**
 * The review step's pre-launch analysis: eligible audience, duration and
 * finish with the number's real capacity and the messaging limit, the Meta
 * cost from the rate card and, only with enough history, expected rates.
 */
export function ForecastPanel({ result: r }: { result: ForecastResult }) {
    const t = useT();
    const numbers = useNumbers();
    const { number: n, percent: pct } = numbers;
    const formatDateTime = useFormatDateTime();
    if (!r) {
        return (
            <p
                className="flex items-center gap-2 text-sm text-muted-foreground"
                role="status"
                data-testid="campaign-forecast"
                data-state="loading"
            >
                <Spinner /> {t('analytics.forecast.loading')}
            </p>
        );
    }
    if (!r.ok) {
        return (
            <Alert
                variant="destructive"
                data-testid="campaign-forecast"
                data-state="error"
            >
                <AlertDescription>
                    {t('analytics.forecast.failed')} {r.message}
                </AlertDescription>
            </Alert>
        );
    }
    const f = r.data;
    const rates = f.rates;
    return (
        <section
            className="space-y-4 rounded-lg border p-4"
            data-testid="campaign-forecast"
            data-state="ready"
        >
            <div className="flex items-center justify-between gap-2">
                <h3 className="font-medium">{t('analytics.forecast.title')}</h3>
                <SourceBadge source="system" />
            </div>
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <div className="space-y-1">
                    <dt className="flex items-center gap-2 text-muted-foreground">
                        <Gauge className="size-4" />{' '}
                        {t('analytics.forecast.eligible')}
                    </dt>
                    <dd className="text-lg font-semibold tabular-nums">
                        {n(f.eligible)}
                        <span className="ml-2 text-sm font-normal text-muted-foreground">
                            {t('analytics.forecast.blocked')}: {n(f.blocked)}
                        </span>
                    </dd>
                </div>
                <div className="space-y-1">
                    <dt className="flex items-center gap-2 text-muted-foreground">
                        <CalendarClock className="size-4" />{' '}
                        {t('analytics.forecast.duration')}
                    </dt>
                    <dd data-testid="forecast-duration">
                        {f.duration_seconds == null ? (
                            t('analytics.forecast.noCapacity')
                        ) : (
                            <>
                                <span className="text-lg font-semibold">
                                    {formatDuration(t, f.duration_seconds)}
                                </span>
                                {f.finish_at && (
                                    <span className="ml-2 text-muted-foreground">
                                        {t('analytics.forecast.finish')}:{' '}
                                        {formatDateTime(f.finish_at)}
                                    </span>
                                )}
                            </>
                        )}
                        <p className="text-xs text-muted-foreground">
                            {t('analytics.forecast.sharePerSecond', {
                                rate: formatRate(
                                    t,
                                    numbers,
                                    f.capacity.share_mps,
                                ),
                                capacity: formatRate(
                                    t,
                                    numbers,
                                    f.capacity.campaign_capacity_mps,
                                ),
                            })}
                            {f.capacity.others.length > 0 &&
                                ` ${t('analytics.forecast.others', { count: f.capacity.others.length })}`}
                        </p>
                        {f.capacity.throughput_cap_mps != null && (
                            <p
                                className="text-xs text-amber-600 dark:text-amber-400"
                                data-testid="forecast-cap"
                            >
                                {t('channels.numbers.capWarning', {
                                    mps: f.capacity.throughput_cap_mps,
                                })}
                            </p>
                        )}
                        <p
                            className="text-xs text-muted-foreground"
                            data-testid="forecast-limit"
                        >
                            {f.limit.limit === 0
                                ? t('analytics.forecast.noLimit')
                                : f.limit.windows > 1
                                  ? t('analytics.forecast.windows', {
                                        remaining: n(f.limit.remaining),
                                        windows: f.limit.windows,
                                    })
                                  : t('analytics.forecast.limitFits', {
                                        remaining: n(f.limit.remaining),
                                    })}
                        </p>
                        {f.limit.assumed && (
                            <p
                                className="text-xs text-muted-foreground"
                                data-testid="forecast-limit-assumed"
                            >
                                {assumedLimit(t, f.limit)}
                            </p>
                        )}
                    </dd>
                </div>
                <div className="space-y-1">
                    <dt className="flex items-center gap-2 text-muted-foreground">
                        <Receipt className="size-4" />{' '}
                        {t('analytics.forecast.cost')}
                    </dt>
                    <dd data-testid="forecast-cost">
                        <span className="text-lg font-semibold tabular-nums">
                            <ForecastCost cost={f.cost} />
                        </span>
                        {f.cost.free > 0 && (
                            <p className="text-xs text-muted-foreground">
                                {t('analytics.forecast.free', {
                                    count: n(f.cost.free),
                                })}
                            </p>
                        )}
                        <p className="text-xs text-muted-foreground">
                            {t('analytics.forecast.costHint')}
                        </p>
                    </dd>
                </div>
                <div className="space-y-1">
                    <dt className="flex items-center gap-2 text-muted-foreground">
                        <TrendingUp className="size-4" />{' '}
                        {t('analytics.forecast.rates')}
                    </dt>
                    <dd data-testid="forecast-rates" data-status={rates.status}>
                        {rates.status !== 'ok' ? (
                            <p className="text-muted-foreground">
                                {t('analytics.forecast.insufficient', {
                                    campaigns: rates.campaigns,
                                    campaignsNeeded: rates.campaigns_needed,
                                    recipients: n(rates.recipients),
                                    recipientsNeeded: n(
                                        rates.recipients_needed,
                                    ),
                                })}
                            </p>
                        ) : (
                            <>
                                <ul className="space-y-0.5">
                                    {(
                                        [
                                            [
                                                'delivery',
                                                rates.delivery_rate,
                                                f.expected.delivered,
                                            ],
                                            [
                                                'read',
                                                rates.read_rate,
                                                f.expected.read,
                                            ],
                                            [
                                                'reply',
                                                rates.reply_rate,
                                                f.expected.replied,
                                            ],
                                            [
                                                'positive',
                                                rates.positive_rate,
                                                f.expected.positive,
                                            ],
                                            [
                                                'opt_out',
                                                rates.opt_out_rate,
                                                f.expected.opted_out,
                                            ],
                                        ] as const
                                    ).map(([k, rate, count]) => (
                                        <li
                                            key={k}
                                            className="flex justify-between gap-2"
                                        >
                                            <span className="text-muted-foreground">
                                                {t(`analytics.rates.${k}`)}
                                            </span>
                                            <span className="tabular-nums">
                                                {pct(rate)}
                                                {count != null &&
                                                    ` · ${t('analytics.forecast.expected')} ${n(count)}`}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                                <p className="text-xs text-muted-foreground">
                                    {t('analytics.forecast.basedOn', {
                                        count: rates.campaigns,
                                        recipients: n(rates.recipients),
                                    })}
                                </p>
                            </>
                        )}
                    </dd>
                </div>
            </dl>
            <p className="text-xs text-muted-foreground">
                {t('analytics.forecast.snapshotNote')}
            </p>
        </section>
    );
}
