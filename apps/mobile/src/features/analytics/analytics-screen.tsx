import { BarChart3, ChevronDown } from 'lucide-react-native';
import { useMemo, useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import {
    useCampaign,
    useCampaignList,
    useCampaignsLive,
} from '@/features/campaigns/api';
import { CampaignRow } from '@/features/campaigns/campaign-list';
import { count, percent } from '@/features/campaigns/model';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { ModuleGate } from '@/navigation/use-modules';
import {
    Badge,
    Banner,
    Donut,
    EmptyState,
    ErrorState,
    Kpi,
    KpiGrid,
    LineChart,
    LoadingState,
    PressableScale,
    Screen,
    SegmentedControl,
    Sheet,
    StackedBar,
    Text,
} from '@/ui';

import {
    useCampaignAnalytics,
    useCampaignBreakdown,
    useCampaignForecastVsActual,
} from './api';
import {
    DIMENSIONS,
    breakdownBars,
    forecastRows,
    funnelSegments,
    hourlySeries,
    metricValue,
    reachSegments,
    reactionSegments,
    type BreakdownDimension,
} from './model';

function Card({ title, children }: { title: string; children: ReactNode }) {
    const { colors, spacing, radius } = useTheme();
    const { split } = useLayout();
    return (
        <View
            style={{
                flexGrow: 1,
                flexBasis: split ? 360 : '100%',
                padding: spacing.md,
                gap: spacing.md,
                borderRadius: radius.xl,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
            }}
        >
            <Text variant="overline" color="textMuted" role="heading">
                {title}
            </Text>
            {children}
        </View>
    );
}

/**
 * The analysis center of one campaign: KPIs and rates, the funnel, reach,
 * reactions, the hourly timeline, breakdowns and forecast vs actual. On
 * tablets the cards sit in columns.
 */
export function AnalyticsScreen({ initialId }: { initialId?: string }) {
    const { t } = useI18n();
    const { spacing, colors } = useTheme();
    const [picked, setPicked] = useState<string | undefined>(initialId);
    const [picker, setPicker] = useState(false);
    const list = useCampaignList();
    useCampaignsLive(picked);
    const candidates = useMemo(
        () =>
            (list.data?.pages.flatMap((p) => p.data) ?? []).filter(
                (c) => c.status !== 'draft',
            ),
        [list.data],
    );
    const id = picked ?? candidates[0]?.id;
    const campaign = useCampaign(id);
    const c = campaign.data;

    let body: ReactNode;
    if (!id) {
        body = list.isPending ? (
            <LoadingState />
        ) : list.isError ? (
            <ErrorState
                body={errorMessage(t, list.error)}
                onRetry={() => void list.refetch()}
            />
        ) : (
            <EmptyState
                icon={BarChart3}
                title={t('campaigns.analytics.noCampaigns')}
            />
        );
    } else body = <CampaignAnalytics id={id} status={c?.status} />;

    return (
        <ModuleGate module="analytics">
            <Screen
                testID="analytics-screen"
                title={t('campaigns.analytics.title')}
                scroll={false}
            >
                {id ? (
                    <PressableScale
                        testID="analytics-pick"
                        role="button"
                        accessibilityLabel={`${t('campaigns.analytics.pick')}: ${c?.name ?? ''}`}
                        accessibilityHint={t('campaigns.analytics.pickTitle')}
                        onPress={() => setPicker(true)}
                        style={{
                            marginHorizontal: spacing.lg,
                            minHeight: 44,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.sm,
                            padding: spacing.md,
                            borderRadius: 12,
                            borderWidth: 1,
                            borderColor: colors.border,
                            backgroundColor: colors.surface,
                        }}
                    >
                        <View style={{ flex: 1 }}>
                            <Text variant="caption" color="textMuted">
                                {t('campaigns.analytics.pick')}
                            </Text>
                            <Text variant="label" numberOfLines={1}>
                                {c?.name ?? '…'}
                            </Text>
                        </View>
                        {c ? (
                            <Badge label={t(`campaigns.status.${c.status}`)} />
                        ) : null}
                        <ChevronDown color={colors.textMuted} size={20} />
                    </PressableScale>
                ) : null}
                {body}
                <Sheet
                    visible={picker}
                    onClose={() => setPicker(false)}
                    title={t('campaigns.analytics.pickTitle')}
                >
                    <View testID="analytics-picker">
                        {candidates.map((x) => (
                            <CampaignRow
                                key={x.id}
                                campaign={x}
                                selected={x.id === id}
                                onPress={() => {
                                    setPicked(x.id);
                                    setPicker(false);
                                }}
                            />
                        ))}
                    </View>
                </Sheet>
            </Screen>
        </ModuleGate>
    );
}

function CampaignAnalytics({
    id,
    status,
}: {
    id: string;
    status?: Parameters<typeof useCampaignAnalytics>[1];
}) {
    const { t, intl } = useI18n();
    const { spacing, colors } = useTheme();
    const q = useCampaignAnalytics(id, status);
    const fva = useCampaignForecastVsActual(id);
    const [dim, setDim] = useState<BreakdownDimension>('tag');
    const breakdown = useCampaignBreakdown(id, dim);
    const a = q.data;
    if (!a) {
        if (q.isError)
            return (
                <ErrorState
                    body={errorMessage(t, q.error)}
                    onRetry={() => void q.refetch()}
                />
            );
        return <LoadingState />;
    }
    const m = (k: string) => t(`campaigns.analytics.metric.${k}` as MessageKey);
    const reachLabel = (k: string) =>
        k === 'reached'
            ? t('campaigns.analytics.reached')
            : [
                    'temporary',
                    'rejected_by_meta',
                    'ecosystem_limit',
                    'undeliverable',
                    'permanent',
                    'never_sent',
                    'user_stopped_marketing',
                    'blocked_by_consent',
                ].includes(k)
              ? t(`campaigns.failedReason.${k}` as MessageKey)
              : k;
    const funnel = funnelSegments(a, m);
    const reactions = reactionSegments(a, m);
    const reach = reachSegments(a.classes, reachLabel);
    const hourly = hourlySeries(a.hourly, intl);
    const bars = breakdownBars(breakdown.data ?? []);
    const maxRecipients = Math.max(1, ...bars.map((b) => b.recipients));
    const rows = fva.data ? forecastRows(fva.data.metrics) : [];
    return (
        <ScrollView
            testID="analytics-body"
            contentContainerStyle={{
                padding: spacing.lg,
                gap: spacing.md,
                paddingBottom: spacing.xxl,
            }}
            refreshControl={
                <RefreshControl
                    refreshing={q.isRefetching}
                    onRefresh={() => void q.refetch()}
                    tintColor={colors.primary}
                    colors={[colors.primary]}
                />
            }
        >
            {status && status !== 'completed' && status !== 'cancelled' ? (
                <Banner
                    tone="info"
                    title={t('campaigns.analytics.provisional')}
                />
            ) : null}
            <KpiGrid>
                <Kpi
                    testID="analytics-kpi-audience"
                    label={m('audience')}
                    value={count(metricValue(a, 'audience'), intl)}
                />
                <Kpi
                    testID="analytics-kpi-delivered"
                    label={m('delivered')}
                    value={percent(a.rates.delivery, intl)}
                    hint={count(metricValue(a, 'delivered'), intl)}
                    tone="primary"
                />
                <Kpi
                    label={m('read')}
                    value={percent(a.rates.read, intl)}
                    hint={count(metricValue(a, 'read'), intl)}
                    tone="success"
                />
                <Kpi
                    label={m('replied')}
                    value={percent(a.rates.reply, intl)}
                    hint={count(metricValue(a, 'replied'), intl)}
                    tone="ai"
                />
                <Kpi
                    label={m('opted_out')}
                    value={percent(a.rates.opt_out, intl)}
                    hint={count(metricValue(a, 'opted_out'), intl)}
                    tone={metricValue(a, 'opted_out') ? 'warning' : 'text'}
                />
            </KpiGrid>
            <View
                style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: spacing.md,
                }}
            >
                <Card title={t('campaigns.analytics.funnel')}>
                    <StackedBar
                        testID="analytics-funnel"
                        label={t('campaigns.analytics.funnel')}
                        segments={funnel}
                    />
                    <Text variant="caption" color="textMuted">
                        {t('campaigns.analytics.metaSource')}
                    </Text>
                </Card>
                {reach.length ? (
                    <Card title={t('campaigns.analytics.reach')}>
                        <Donut
                            testID="analytics-reach"
                            label={t('campaigns.analytics.reach')}
                            segments={reach}
                            center={percent(
                                metricValue(a, 'audience')
                                    ? (a.classes.reached ?? 0) /
                                          metricValue(a, 'audience')
                                    : null,
                                intl,
                            )}
                        />
                    </Card>
                ) : null}
                {reactions.length ? (
                    <Card title={t('campaigns.analytics.reactions')}>
                        <Donut
                            testID="analytics-reactions"
                            label={t('campaigns.analytics.reactions')}
                            segments={reactions}
                            center={count(metricValue(a, 'replied'), intl)}
                        />
                        <Text variant="caption" color="textMuted">
                            {t('campaigns.analytics.systemSource')}
                        </Text>
                    </Card>
                ) : null}
                {hourly.sent.length > 1 ? (
                    <Card title={t('campaigns.analytics.hourly')}>
                        <LineChart
                            testID="analytics-hourly"
                            label={t('campaigns.analytics.hourly')}
                            series={[
                                {
                                    label: m('sent'),
                                    tone: 'ai',
                                    data: hourly.sent,
                                },
                                {
                                    label: m('delivered'),
                                    tone: 'primary',
                                    data: hourly.delivered,
                                },
                                {
                                    label: m('read'),
                                    tone: 'success',
                                    data: hourly.read,
                                },
                                {
                                    label: m('replied'),
                                    tone: 'warning',
                                    data: hourly.replied,
                                },
                            ]}
                        />
                    </Card>
                ) : null}
                <Card title={t('campaigns.analytics.breakdown')}>
                    <SegmentedControl<BreakdownDimension>
                        testID="analytics-dimension"
                        label={t('campaigns.analytics.breakdown')}
                        value={dim}
                        onChange={setDim}
                        options={DIMENSIONS.map((d) => ({
                            value: d,
                            label: t(`campaigns.analytics.dimension.${d}`),
                        }))}
                    />
                    {breakdown.isPending ? (
                        <Text color="textMuted">{t('common.loading')}</Text>
                    ) : bars.length === 0 ? (
                        <Text color="textMuted">
                            {t('campaigns.analytics.noBreakdown')}
                        </Text>
                    ) : (
                        bars.slice(0, 12).map((b) => (
                            <View
                                key={b.key}
                                accessible
                                accessibilityLabel={`${b.label}: ${count(b.recipients, intl)}, ${m('read')} ${percent(b.readRatio, intl)}, ${m('replied')} ${percent(b.replyRatio, intl)}`}
                                style={{ gap: spacing.xxs }}
                            >
                                <View
                                    style={{
                                        flexDirection: 'row',
                                        justifyContent: 'space-between',
                                        gap: spacing.sm,
                                    }}
                                >
                                    <Text
                                        variant="label"
                                        numberOfLines={1}
                                        style={{ flex: 1 }}
                                    >
                                        {b.label}
                                    </Text>
                                    <Text variant="caption" color="textMuted">
                                        {count(b.recipients, intl)} ·{' '}
                                        {percent(b.readRatio, intl)}
                                    </Text>
                                </View>
                                <View
                                    style={{
                                        height: 6,
                                        borderRadius: 3,
                                        backgroundColor: colors.surfaceSunken,
                                        overflow: 'hidden',
                                    }}
                                >
                                    <View
                                        style={{
                                            height: 6,
                                            width: `${(b.recipients / maxRecipients) * 100}%`,
                                            backgroundColor: colors.primary,
                                        }}
                                    />
                                </View>
                            </View>
                        ))
                    )}
                </Card>
                <Card title={t('campaigns.analytics.forecast')}>
                    {fva.isPending ? (
                        <Text color="textMuted">{t('common.loading')}</Text>
                    ) : rows.length === 0 ? (
                        <Text color="textMuted" testID="analytics-no-forecast">
                            {t('campaigns.analytics.noForecast')}
                        </Text>
                    ) : (
                        rows.map((r) => (
                            <View
                                key={r.metric}
                                style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: spacing.sm,
                                }}
                            >
                                <View style={{ flex: 1 }}>
                                    <Text variant="label">
                                        {[
                                            'total',
                                            'eligible',
                                            'blocked',
                                            'sent',
                                            'delivered',
                                            'read',
                                            'replied',
                                            'positive',
                                            'negative',
                                            'opted_out',
                                        ].includes(r.metric)
                                            ? m(r.metric)
                                            : r.metric}
                                    </Text>
                                    <Text variant="caption" color="textMuted">
                                        {t(
                                            'campaigns.analytics.forecastValue',
                                            {
                                                forecast: count(
                                                    r.forecast,
                                                    intl,
                                                ),
                                                actual: count(r.actual, intl),
                                            },
                                        )}
                                    </Text>
                                </View>
                                {r.deltaPct !== null ? (
                                    <Badge
                                        tone={
                                            Math.abs(r.deltaPct) < 5
                                                ? 'neutral'
                                                : 'primary'
                                        }
                                        label={`${r.deltaPct > 0 ? '+' : ''}${new Intl.NumberFormat(
                                            intl,
                                            { maximumFractionDigits: 1 },
                                        ).format(r.deltaPct)}%`}
                                    />
                                ) : null}
                            </View>
                        ))
                    )}
                </Card>
                <Card title={t('campaigns.analytics.quality')}>
                    <Text>
                        {t('campaigns.analytics.numberQuality', {
                            value: a.number_quality || '–',
                        })}
                    </Text>
                    <Text>
                        {t('campaigns.analytics.templateQuality', {
                            value: a.template_quality || '–',
                        })}
                    </Text>
                </Card>
            </View>
        </ScrollView>
    );
}
