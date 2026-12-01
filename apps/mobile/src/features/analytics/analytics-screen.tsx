import { Stack } from 'expo-router';
import { BarChart3, ChevronDown, Info } from 'lucide-react-native';
import { useMemo, useState, type ReactNode } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { Line, Note, Pill } from '@/features/automations/parts';
import {
    useCampaign,
    useCampaignList,
    useCampaignsLive,
} from '@/features/campaigns/api';
import { count, percent } from '@/features/campaigns/model';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { ModuleGate } from '@/navigation/use-modules';
import { Donut, Kpi, KpiGrid, LineChart, StackedBar } from '@/ui/charts';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    GroupBox,
    NativeSheet,
    ScrollBody,
    Segmented,
    SheetRow,
    StateView,
} from '@/ui/kit';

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

/** A titled group; on tablets the groups sit in columns. */
function Card({ title, children }: { title: string; children: ReactNode }) {
    const { spacing } = useTheme();
    const { split } = useLayout();
    return (
        <GroupBox
            title={title}
            style={{ flexGrow: 1, flexBasis: split ? 360 : '100%' }}
        >
            <View style={{ gap: spacing.md }}>{children}</View>
        </GroupBox>
    );
}

/**
 * The analysis center of one campaign under a large native title: the
 * campaign picker (a native sheet), KPIs and rates, the funnel, reach,
 * reactions, the hourly timeline, breakdowns and forecast vs actual. On
 * tablets the groups sit in columns.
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
            <StateView kind="loading" />
        ) : list.isError ? (
            <StateView
                kind="error"
                body={errorMessage(t, list.error)}
                onRetry={() => void list.refetch()}
            />
        ) : (
            <StateView
                kind="empty"
                icon={BarChart3}
                title={t('campaigns.analytics.noCampaigns')}
            />
        );
    } else
        body = (
            <CampaignAnalytics
                id={id}
                status={c?.status}
                header={
                    <Pressable
                        testID="analytics-pick"
                        role="button"
                        accessibilityLabel={`${t('campaigns.analytics.pick')}: ${c?.name ?? ''}`}
                        accessibilityHint={t('campaigns.analytics.pickTitle')}
                        onPress={() => setPicker(true)}
                        android_ripple={{ color: colors.border }}
                        style={({ pressed }) => ({
                            minHeight: 56,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.sm,
                            paddingHorizontal: spacing.lg,
                            paddingVertical: spacing.md,
                            borderRadius: Platform.OS === 'ios' ? 12 : 16,
                            backgroundColor:
                                pressed && Platform.OS === 'ios'
                                    ? colors.surfaceSunken
                                    : colors.surface,
                        })}
                    >
                        <View style={{ flex: 1, gap: 2 }}>
                            <Line role="footnote" muted>
                                {t('campaigns.analytics.pick')}
                            </Line>
                            <Line role="bodyStrong" numberOfLines={1}>
                                {c?.name ?? '…'}
                            </Line>
                        </View>
                        {c ? (
                            <Pill label={t(`campaigns.status.${c.status}`)} />
                        ) : null}
                        <ChevronDown color={colors.textMuted} size={20} />
                    </Pressable>
                }
            />
        );

    return (
        <ModuleGate module="analytics">
            <View testID="analytics-screen" style={{ flex: 1 }}>
                <Stack.Screen
                    options={{
                        title: t('campaigns.analytics.title'),
                        headerLargeTitle: Platform.OS === 'ios',
                    }}
                />
                <OfflineBanner />
                {body}
                <NativeSheet
                    visible={picker}
                    onClose={() => setPicker(false)}
                    title={t('campaigns.analytics.pickTitle')}
                    size="half"
                >
                    <View testID="analytics-picker">
                        {candidates.map((x) => (
                            <SheetRow
                                key={x.id}
                                testID={`analytics-campaign-${x.id}`}
                                title={x.name}
                                subtitle={t(`campaigns.status.${x.status}`)}
                                checked={x.id === id}
                                onPress={() => {
                                    setPicked(x.id);
                                    setPicker(false);
                                }}
                            />
                        ))}
                    </View>
                </NativeSheet>
            </View>
        </ModuleGate>
    );
}

function CampaignAnalytics({
    id,
    status,
    header,
}: {
    id: string;
    status?: Parameters<typeof useCampaignAnalytics>[1];
    header: ReactNode;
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
                <StateView
                    kind="error"
                    body={errorMessage(t, q.error)}
                    onRetry={() => void q.refetch()}
                />
            );
        return <StateView kind="loading" />;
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
        <ScrollBody
            testID="analytics-body"
            refreshing={q.isRefetching}
            onRefresh={() => void q.refetch()}
        >
            {header}
            {status && status !== 'completed' && status !== 'cancelled' ? (
                <Note
                    icon={Info}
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
                    <Line role="footnote" muted>
                        {t('campaigns.analytics.metaSource')}
                    </Line>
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
                        <Line role="footnote" muted>
                            {t('campaigns.analytics.systemSource')}
                        </Line>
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
                    <Segmented<BreakdownDimension>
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
                        <Line muted>{t('common.loading')}</Line>
                    ) : bars.length === 0 ? (
                        <Line muted>
                            {t('campaigns.analytics.noBreakdown')}
                        </Line>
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
                                    <View style={{ flex: 1 }}>
                                        <Line role="subhead" numberOfLines={1}>
                                            {b.label}
                                        </Line>
                                    </View>
                                    <Line role="footnote" muted>
                                        {count(b.recipients, intl)} ·{' '}
                                        {percent(b.readRatio, intl)}
                                    </Line>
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
                        <Line muted>{t('common.loading')}</Line>
                    ) : rows.length === 0 ? (
                        <Line muted testID="analytics-no-forecast">
                            {t('campaigns.analytics.noForecast')}
                        </Line>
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
                                    <Line role="subhead">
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
                                    </Line>
                                    <Line role="footnote" muted>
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
                                    </Line>
                                </View>
                                {r.deltaPct !== null ? (
                                    <Pill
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
                    <Line>
                        {t('campaigns.analytics.numberQuality', {
                            value: a.number_quality || '–',
                        })}
                    </Line>
                    <Line>
                        {t('campaigns.analytics.templateQuality', {
                            value: a.template_quality || '–',
                        })}
                    </Line>
                </Card>
            </View>
        </ScrollBody>
    );
}
