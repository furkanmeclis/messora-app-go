import { Stack } from 'expo-router';
import {
    Banknote,
    CalendarClock,
    Hash,
    LayoutTemplate,
    Sparkles,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { Line, Pill } from '@/features/automations/parts';
import { unreachedHint, unreachedLabel } from '@/features/campaigns/failures';
import {
    count,
    isActive,
    money,
    percent,
    type Campaign,
    type Results,
} from '@/features/campaigns/model';
import { ExportButton } from '@/features/campaigns/compare-screen';
import { useCampaignLabels } from '@/features/campaigns/labels-api';
import { AmountRow } from '@/features/campaigns/results';
import { qualityOf } from '@/features/channels/api';
import { useI18n } from '@/i18n/i18n';
import { Columns } from '@/ui/charts';
import { useTimeZone } from '@/ui/date';
import {
    ErrorNotice,
    FilterChip,
    GroupBox,
    Notice,
    ScrollBody,
    SheetInfo,
    SheetSection,
    StateView,
} from '@/ui/kit';

import { defaultActivity, type ActivityQuery } from './activity';
import { ActivityPanel } from './activity-panel';
import {
    useCampaignAnalytics,
    useCampaignBreakdown,
    useCampaignForecastVsActual,
} from './api';
import {
    aiCostOf,
    breakdownBars,
    DIMENSIONS,
    forecastRows,
    HOURLY,
    metricValue,
    overTime,
    type Analytics,
    type BreakdownDimension,
    type HourlyMetric,
} from './model';
import { Chips, Headline } from './parts';

/** The API's own shares with the people behind them. */
function resultsFrom(a: Analytics): Results {
    const v = (k: string) => metricValue(a, k);
    const eligible = v('eligible') || v('audience') - v('blocked');
    return {
        recipients: v('audience'),
        eligible,
        sent: v('sent'),
        delivered: v('delivered'),
        read: v('read'),
        replied: v('replied'),
        failed: v('failed'),
        optedOut: v('opted_out'),
        rates: {
            sent: a.rates.sent,
            delivery: a.rates.delivery,
            read: a.rates.read,
            reply: a.rates.reply,
            optOut: a.rates.opt_out,
            failed: eligible > 0 ? v('failed') / eligible : null,
        },
    };
}

/**
 * One campaign's analysis: the shares that matter, when people read and
 * answered, how they reacted, who was not reached, which groups did best,
 * the cost and the forecast. A part without numbers is left out.
 */
export function CampaignAnalytics({
    id,
    campaign: c,
    header,
}: {
    id: string;
    campaign?: Campaign;
    header: ReactNode;
}) {
    const { t, intl } = useI18n();
    const tz = useTimeZone();
    const [picked, setPicked] = useState<ActivityQuery | null>(null);
    const query = picked ?? defaultActivity(c);
    const q = useCampaignAnalytics(id, c?.status, query);
    // Another period or interval keeps the numbers on the screen while it
    // is read, and when it cannot be.
    const [last, setLast] = useState(q.data);
    if (q.data && q.data !== last) setLast(q.data);
    const a = q.data ?? last;
    const r = a && resultsFrom(a);
    const waiting = c && (c.status === 'scheduled' || c.status === 'draft');
    // Files came with campaign labels: an older server has neither.
    const { supported } = useCampaignLabels();
    const canExport = supported && !waiting && Boolean(r && r.sent + r.failed);
    return (
        <>
            <Stack.Screen
                options={{
                    headerRight: canExport
                        ? () => (
                              <ExportButton
                                  label={t('compare.analysisExport')}
                                  selection={{
                                      campaign_ids: [id],
                                      window_hours: 0,
                                  }}
                              />
                          )
                        : undefined,
                }}
            />
            <ScrollBody
                grouped
                testID="analytics-body"
                refreshing={q.isRefetching}
                onRefresh={() => void q.refetch()}
            >
                {header}
                {waiting || (r && r.sent + r.failed === 0) ? (
                    <StateView
                        kind="empty"
                        testID="analytics-not-sent"
                        icon={CalendarClock}
                        title={t('campaigns.analytics.nothingSent')}
                        body={
                            c?.status === 'scheduled' && c.scheduled_at
                                ? t('campaigns.scheduledFor', {
                                      when: tz.format(c.scheduled_at),
                                  })
                                : t('campaigns.analytics.comeBack')
                        }
                    />
                ) : !a || !r ? (
                    q.isError ? (
                        <ErrorNotice
                            title={errorMessage(t, q.error)}
                            onRetry={() => void q.refetch()}
                        />
                    ) : (
                        <StateView kind="loading" />
                    )
                ) : (
                    <>
                        {c && (isActive(c.status) || c.status === 'paused') ? (
                            <Notice
                                title={t('campaigns.analytics.provisional')}
                            />
                        ) : null}
                        <Headline results={r} />
                        <Line role="footnote" muted>
                            {t('campaigns.analytics.summary', {
                                sent: count(r.sent, intl),
                                recipients: count(r.recipients, intl),
                                failed: count(r.failed, intl),
                            })}
                        </Line>
                        {a.series ? (
                            <ActivityPanel
                                series={a.series}
                                query={query}
                                onQuery={setPicked}
                                busy={!q.data && q.isFetching}
                                error={
                                    !q.data && q.isError && !q.isFetching
                                        ? errorMessage(t, q.error)
                                        : undefined
                                }
                                onRetry={() => void q.refetch()}
                            />
                        ) : (
                            <Time analytics={a} />
                        )}
                        <Reactions analytics={a} />
                        <Unreached analytics={a} />
                        <Breakdown id={id} />
                        <Cost analytics={a} />
                        <Forecast id={id} />
                        <Quality analytics={a} />
                    </>
                )}
            </ScrollBody>
        </>
    );
}

/** Hour by hour, for a server that has no `series` yet. */
function Time({ analytics: a }: { analytics: Analytics }) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const tz = useTimeZone();
    const [metric, setMetric] = useState<HourlyMetric>('read');
    const data = overTime(a.hourly, metric, tz.zone, intl);
    if (data.length < 2) return null;
    return (
        <GroupBox
            title={t('campaigns.analytics.overTime')}
            footer={t('campaigns.analytics.touchHint')}
        >
            <View style={{ gap: spacing.md }}>
                <Chips label={t('campaigns.analytics.overTime')}>
                    {HOURLY.map((m) => (
                        <FilterChip
                            key={m}
                            testID={`analytics-time-${m}`}
                            label={t(`campaigns.stats.${m}`)}
                            selected={m === metric}
                            onPress={() => setMetric(m)}
                        />
                    ))}
                </Chips>
                <Columns
                    key={metric}
                    testID="analytics-hourly"
                    label={t(`campaigns.stats.${metric}`)}
                    data={data}
                    format={(v) => count(v, intl)}
                />
            </View>
        </GroupBox>
    );
}

function Reactions({ analytics: a }: { analytics: Analytics }) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const replied = metricValue(a, 'replied');
    const rows = (['positive', 'neutral', 'negative'] as const).map(
        (k) => [k, metricValue(a, k)] as const,
    );
    if (!rows.some(([, v]) => v > 0)) return null;
    const whole = Math.max(replied, ...rows.map(([, v]) => v));
    return (
        <GroupBox
            testID="analytics-reactions"
            title={t('campaigns.analytics.reactions')}
            footer={t('campaigns.analytics.reactionsHint')}
        >
            <View style={{ gap: spacing.lg }}>
                {rows.map(([k, v]) => (
                    <AmountRow
                        key={k}
                        label={t(`campaigns.analytics.metric.${k}`)}
                        value={count(v, intl)}
                        detail={percent(v / whole, intl)}
                        ratio={v / whole}
                    />
                ))}
            </View>
        </GroupBox>
    );
}

function Unreached({ analytics: a }: { analytics: Analytics }) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const rows = Object.entries(a.classes)
        .filter(([k, v]) => k !== 'reached' && v > 0)
        .sort((x, y) => y[1] - x[1]);
    if (!rows.length) return null;
    const total = rows.reduce((s, [, v]) => s + v, 0);
    return (
        <GroupBox
            testID="analytics-unreached"
            title={t('campaigns.unreachedTitle', { count: count(total, intl) })}
        >
            <View style={{ gap: spacing.lg }}>
                {rows.map(([k, v]) => (
                    <AmountRow
                        key={k}
                        label={unreachedLabel(t, k)}
                        hint={unreachedHint(t, k)}
                        value={count(v, intl)}
                        detail={percent(v / total, intl)}
                        ratio={v / total}
                        tone="danger"
                    />
                ))}
            </View>
        </GroupBox>
    );
}

/** The most groups listed before the rest is asked for. */
const TOP = 6;

function Breakdown({ id }: { id: string }) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const [dim, setDim] = useState<BreakdownDimension>('tag');
    const [all, setAll] = useState(false);
    const q = useCampaignBreakdown(id, dim);
    const bars = breakdownBars(q.data ?? []);
    const max = Math.max(1, ...bars.map((b) => b.recipients));
    return (
        <GroupBox title={t('campaigns.analytics.breakdown')}>
            <View style={{ gap: spacing.lg }}>
                <Chips label={t('campaigns.analytics.breakdown')}>
                    {DIMENSIONS.map((d) => (
                        <FilterChip
                            key={d}
                            testID={`analytics-dimension-${d}`}
                            label={t(`campaigns.analytics.dimension.${d}`)}
                            selected={d === dim}
                            onPress={() => {
                                setDim(d);
                                setAll(false);
                            }}
                        />
                    ))}
                </Chips>
                {q.isPending ? (
                    <Line muted>{t('common.loading')}</Line>
                ) : q.isError ? (
                    <ErrorNotice
                        title={errorMessage(t, q.error)}
                        onRetry={() => void q.refetch()}
                    />
                ) : !bars.length ? (
                    <Line muted>{t('campaigns.analytics.noBreakdown')}</Line>
                ) : (
                    (all ? bars : bars.slice(0, TOP)).map((b) => (
                        <AmountRow
                            key={b.key}
                            label={b.label || t('campaigns.analytics.noGroup')}
                            value={count(b.recipients, intl)}
                            ratio={b.recipients / max}
                            hint={[
                                `${t('campaigns.stats.read')} ${percent(b.readRatio, intl)}`,
                                `${t('campaigns.stats.replied')} ${percent(b.replyRatio, intl)}`,
                            ].join(' · ')}
                        />
                    ))
                )}
                {!all && bars.length > TOP ? (
                    <FilterChip
                        testID="analytics-breakdown-all"
                        label={t('campaigns.wizard.showAll', {
                            count: count(bars.length, intl),
                        })}
                        selected={false}
                        onPress={() => setAll(true)}
                    />
                ) : null}
            </View>
        </GroupBox>
    );
}

function Cost({ analytics: a }: { analytics: Analytics }) {
    const { t, intl } = useI18n();
    const ai = aiCostOf(a.ai_cost);
    if (!a.priced && !a.unpriced && !ai) return null;
    return (
        <SheetSection
            title={t('campaigns.analytics.cost')}
            footer={[
                t('campaigns.analytics.costHint'),
                a.unpriced
                    ? t('campaigns.forecast.notInRateCard', {
                          count: count(a.unpriced, intl),
                      })
                    : null,
            ]
                .filter(Boolean)
                .join('\n')}
        >
            <SheetInfo
                icon={Banknote}
                label={t('campaigns.forecast.cost')}
                value={money(a.cost_estimate, a.currency, intl)}
            />
            {ai ? (
                <SheetInfo
                    icon={Sparkles}
                    label={t('campaigns.analytics.aiCost')}
                    value={[
                        ...ai.own.map((x) => money(x.cost, x.currency, intl)),
                        ...(ai.credits === null
                            ? []
                            : [
                                  t('campaigns.analytics.aiCredits', {
                                      credits: new Intl.NumberFormat(intl, {
                                          maximumFractionDigits: 2,
                                      }).format(ai.credits),
                                  }),
                              ]),
                    ].join(' + ')}
                />
            ) : null}
        </SheetSection>
    );
}

function Forecast({ id }: { id: string }) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const q = useCampaignForecastVsActual(id);
    const rows = q.data ? forecastRows(q.data.metrics) : [];
    if (!rows.length) return null;
    return (
        <GroupBox
            testID="analytics-forecast"
            title={t('campaigns.analytics.forecast')}
        >
            <View style={{ gap: spacing.md }}>
                {rows.map((r) => (
                    <View
                        key={r.metric}
                        accessible
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.sm,
                        }}
                    >
                        <View style={{ flex: 1 }}>
                            <Line role="callout">
                                {t(`campaigns.analytics.metric.${r.metric}`)}
                            </Line>
                            <Line role="footnote" muted>
                                {t('campaigns.analytics.forecastValue', {
                                    forecast: count(r.forecast, intl),
                                    actual: count(r.actual, intl),
                                })}
                            </Line>
                        </View>
                        {r.deltaPct !== null ? (
                            <Pill
                                label={`${r.deltaPct > 0 ? '+' : ''}${percent(r.deltaPct / 100, intl)}`}
                            />
                        ) : null}
                    </View>
                ))}
            </View>
        </GroupBox>
    );
}

function Quality({ analytics: a }: { analytics: Analytics }) {
    const { t } = useI18n();
    return (
        <SheetSection
            title={t('campaigns.analytics.quality')}
            footer={t('campaigns.analytics.qualityHint')}
        >
            <SheetInfo
                icon={Hash}
                label={t('campaigns.number')}
                value={t(`channels.quality.${qualityOf(a.number_quality)}`)}
            />
            <SheetInfo
                icon={LayoutTemplate}
                label={t('campaigns.template')}
                value={t(`channels.quality.${qualityOf(a.template_quality)}`)}
            />
        </SheetSection>
    );
}
