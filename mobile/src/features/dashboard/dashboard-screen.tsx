import { useRouter } from 'expo-router';
import {
    AlertTriangle,
    Lock,
    PauseCircle,
    ShieldAlert,
} from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/error-message';
import { useCan, useMe } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { useModules } from '@/navigation/use-modules';
import { useRealtimeState } from '@/realtime/realtime';
import {
    Badge,
    Banner,
    Button,
    Card,
    ErrorState,
    Kpi,
    KpiGrid,
    LineChart,
    ListRow,
    LoadingState,
    OfflineBanner,
    PressableScale,
    StackedBar,
    Text,
    useToast,
} from '@/ui';

import { useOpsLive, useOpsOverview, usePauseCampaign } from './api';
import {
    activitySeries,
    formatDuration,
    progressSegments,
    summarize,
    waitingFor,
    type OpsCampaign,
    type OpsOverview,
} from './model';

function useNow(ms = 30_000): number {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), ms);
        return () => clearInterval(id);
    }, [ms]);
    return now;
}

/**
 * The operations center (the panel's overview): KPIs, alerts, live
 * campaign progress, the inbox's waiting lists, message activity,
 * automations and shortcuts. Two columns on tablets.
 */
export function DashboardScreen() {
    const { t } = useI18n();
    const me = useMe();
    const ops = useOpsOverview();
    useOpsLive();
    const state = useRealtimeState();
    const { colors, spacing } = useTheme();
    const insets = useSafeAreaInsets();
    const { width, navigation } = useLayout();
    const router = useRouter();
    const wide = width >= 900;
    const firstName = me.data?.user.name.split(' ')[0] ?? '';
    const data = ops.data;

    const body = (() => {
        if (ops.isPending) return <LoadingState />;
        if (ops.isError && !data)
            return (
                <ErrorState
                    title={t('dashboard.unavailable')}
                    body={errorMessage(t, ops.error)}
                    onRetry={() => void ops.refetch()}
                />
            );
        if (!data) return null;
        const empty =
            !data.campaigns &&
            !data.conversations &&
            !data.automations &&
            !data.alerts;
        const left = [
            data.alerts ? <Alerts key="alerts" data={data} /> : null,
            data.campaigns ? <Campaigns key="campaigns" data={data} /> : null,
            data.activity ? <Activity key="activity" data={data} /> : null,
        ];
        const right = [
            data.conversations ? (
                <Conversations key="conversations" data={data} />
            ) : null,
            data.automations ? (
                <Automations key="automations" data={data} />
            ) : null,
            <Shortcuts key="shortcuts" />,
        ];
        return (
            <View style={{ gap: spacing.lg }}>
                <Kpis data={data} />
                {empty ? (
                    <Text color="textMuted">
                        {t('dashboard.nothingToShow')}
                    </Text>
                ) : null}
                {wide ? (
                    <View style={{ flexDirection: 'row', gap: spacing.lg }}>
                        <View style={{ flex: 3, gap: spacing.lg }}>{left}</View>
                        <View style={{ flex: 2, gap: spacing.lg }}>
                            {right}
                        </View>
                    </View>
                ) : (
                    <>
                        {left}
                        {right}
                    </>
                )}
            </View>
        );
    })();

    return (
        <View
            testID="dashboard-screen"
            style={{
                flex: 1,
                backgroundColor: colors.background,
                paddingTop: insets.top,
                paddingLeft: navigation === 'tabs' ? insets.left : 0,
                paddingRight: insets.right,
            }}
        >
            <ScrollView
                contentContainerStyle={{
                    padding: spacing.lg,
                    paddingBottom: spacing.xxl,
                    gap: spacing.lg,
                    flexGrow: 1,
                }}
                refreshControl={
                    <RefreshControl
                        refreshing={ops.isRefetching}
                        onRefresh={() => void ops.refetch()}
                        tintColor={colors.primary}
                    />
                }
            >
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                    }}
                >
                    <View style={{ flex: 1 }}>
                        <Text variant="title" role="heading" numberOfLines={1}>
                            {firstName
                                ? t('dashboard.welcome', { name: firstName })
                                : t('dashboard.title')}
                        </Text>
                        <Text variant="caption" color="textMuted">
                            {t('dashboard.subtitle')}
                        </Text>
                    </View>
                    <View accessibilityLiveRegion="polite">
                        <Badge
                            tone={
                                state === 'connected'
                                    ? 'success'
                                    : state === 'connecting'
                                      ? 'neutral'
                                      : 'warning'
                            }
                            label={t(`dashboard.live.${state}`)}
                        />
                    </View>
                </View>
                <OfflineBanner />
                {me.data && !me.data.user.mfa_enabled ? (
                    <Banner
                        testID="dashboard-protect"
                        tone="warning"
                        icon={ShieldAlert}
                        title={t('dashboard.protect.title')}
                        body={t('dashboard.protect.body')}
                        action={
                            <Button
                                variant="secondary"
                                label={t('dashboard.protect.action')}
                                onPress={() =>
                                    router.push('/settings/security' as never)
                                }
                            />
                        }
                    />
                ) : null}
                {body}
            </ScrollView>
        </View>
    );
}

function Block({
    title,
    action,
    children,
    testID,
}: {
    title: string;
    action?: ReactNode;
    children: ReactNode;
    testID?: string;
}) {
    const { spacing } = useTheme();
    return (
        <Card testID={testID}>
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                }}
            >
                <Text variant="heading" role="heading" style={{ flex: 1 }}>
                    {title}
                </Text>
                {action}
            </View>
            {children}
        </Card>
    );
}

function Kpis({ data }: { data: OpsOverview }) {
    const { t } = useI18n();
    const c = data.campaigns?.counts;
    const v = data.conversations;
    const a = data.automations;
    return (
        <KpiGrid>
            {c ? (
                <>
                    <Kpi
                        testID="kpi-running"
                        label={t('dashboard.kpi.running')}
                        value={String(c.running + c.preparing)}
                        tone={c.running > 0 ? 'primary' : 'text'}
                    />
                    <Kpi
                        label={t('dashboard.kpi.paused')}
                        value={String(c.paused)}
                        tone={c.paused > 0 ? 'warning' : 'text'}
                    />
                    <Kpi
                        label={t('dashboard.kpi.scheduled')}
                        value={String(c.scheduled)}
                    />
                    <Kpi
                        label={t('dashboard.kpi.completedToday')}
                        value={String(c.completed_today)}
                        tone={c.completed_today > 0 ? 'success' : 'text'}
                    />
                </>
            ) : null}
            {v ? (
                <>
                    <Kpi
                        testID="kpi-awaiting"
                        label={t('dashboard.kpi.awaitingHuman')}
                        value={String(v.awaiting_human_total)}
                        tone={v.awaiting_human_total > 0 ? 'danger' : 'text'}
                    />
                    <Kpi
                        label={t('dashboard.kpi.unassigned')}
                        value={String(v.unassigned_total)}
                        tone={v.unassigned_total > 0 ? 'warning' : 'text'}
                    />
                    <Kpi
                        label={t('dashboard.kpi.waitingReply')}
                        value={String(v.waiting_reply_total)}
                    />
                    <Kpi
                        label={t('dashboard.kpi.aiActive')}
                        value={String(v.ai_active)}
                        tone="ai"
                    />
                </>
            ) : null}
            {a ? (
                <Kpi
                    label={t('dashboard.kpi.failedRuns')}
                    value={String(a.failed_total)}
                    tone={a.failed_total > 0 ? 'danger' : 'text'}
                />
            ) : null}
        </KpiGrid>
    );
}

function Alerts({ data }: { data: OpsOverview }) {
    const { t, intl } = useI18n();
    const can = useCan();
    const router = useRouter();
    const a = data.alerts!;
    const items: string[] = [];
    if (a.failed_jobs > 0)
        items.push(t('dashboard.alerts.failedJobs', { count: a.failed_jobs }));
    for (const x of a.accounts) {
        const detail =
            x.status !== 'active'
                ? `${t(`dashboard.alerts.accountStatus.${x.status}`)}${x.last_error ? ` (${x.last_error})` : ''}`
                : x.token_expires_at
                  ? t('dashboard.alerts.tokenExpires', {
                        date: formatWhen(x.token_expires_at, intl),
                    })
                  : (x.token_warning ?? '');
        items.push(t('dashboard.alerts.account', { name: x.name, detail }));
    }
    for (const n of a.numbers)
        items.push(
            t('dashboard.alerts.quality', {
                number: n.display_phone_number,
                quality: t(`dashboard.alerts.qualities.${n.quality_rating}`),
            }),
        );
    for (const e of a.events)
        items.push(
            t('dashboard.alerts.event', {
                kind: e.kind,
                account: e.display_phone_number ?? e.account_name,
            }),
        );
    if (a.ai_budget?.exceeded) items.push(t('dashboard.alerts.budget'));
    if (items.length === 0) return null;
    const showChannels =
        can('channels.read') && (a.accounts.length > 0 || a.numbers.length > 0);
    return (
        <Banner
            testID="dashboard-alerts"
            tone="danger"
            icon={AlertTriangle}
            title={`${t('dashboard.alerts.title')} (${items.length})`}
            body={items.join('\n')}
            action={
                showChannels ? (
                    <Button
                        variant="secondary"
                        label={t('dashboard.alerts.openChannels')}
                        onPress={() => router.navigate('/channels' as never)}
                    />
                ) : undefined
            }
        />
    );
}

function Campaigns({ data }: { data: OpsOverview }) {
    const { t } = useI18n();
    const router = useRouter();
    const list = data.campaigns!.active;
    return (
        <Block
            testID="dashboard-campaigns"
            title={t('dashboard.campaigns.title')}
            action={
                <Button
                    variant="ghost"
                    label={t('dashboard.campaigns.all')}
                    onPress={() => router.navigate('/campaigns' as never)}
                />
            }
        >
            {list.length === 0 ? (
                <Text color="textMuted">{t('dashboard.campaigns.empty')}</Text>
            ) : (
                list.map((c) => <CampaignRow key={c.id} c={c} />)
            )}
        </Block>
    );
}

function CampaignRow({ c }: { c: OpsCampaign }) {
    const { t, intl } = useI18n();
    const can = useCan();
    const router = useRouter();
    const toast = useToast();
    const pause = usePauseCampaign();
    const { spacing, colors, radius } = useTheme();
    const s = summarize(c.counts, c.total_recipients);
    const units = {
        s: t('dashboard.units.s'),
        m: t('dashboard.units.m'),
        h: t('dashboard.units.h'),
    };
    const meta: string[] = [c.display_phone_number];
    if (c.status === 'running' && c.send_rate)
        meta.push(
            t('dashboard.campaigns.rate', {
                rate: new Intl.NumberFormat(intl, {
                    maximumFractionDigits: 1,
                }).format(c.send_rate),
            }),
        );
    if (c.status === 'running' && c.eta_seconds != null)
        meta.push(
            t('dashboard.campaigns.eta', {
                time: formatDuration(c.eta_seconds, units),
            }),
        );
    if (c.status === 'scheduled' && c.scheduled_at)
        meta.push(
            t('dashboard.campaigns.scheduledFor', {
                at: formatWhen(c.scheduled_at, intl),
            }),
        );
    const sending = c.status === 'running' || c.status === 'preparing';
    return (
        <PressableScale
            testID={`ops-campaign-${c.id}`}
            role="button"
            accessibilityLabel={`${c.name}, ${t(`dashboard.campaigns.status.${c.status}`)}, ${s.percent}%`}
            onPress={() => router.push(`/campaigns/${c.id}` as never)}
            style={{
                gap: spacing.xs,
                padding: spacing.md,
                borderRadius: radius.lg,
                backgroundColor: colors.surfaceSunken,
            }}
        >
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                }}
            >
                <Text
                    variant="bodyStrong"
                    numberOfLines={1}
                    style={{ flex: 1 }}
                >
                    {c.name}
                </Text>
                <Badge
                    tone={
                        sending
                            ? 'primary'
                            : c.status.startsWith('paused')
                              ? 'warning'
                              : 'neutral'
                    }
                    label={t(`dashboard.campaigns.status.${c.status}`)}
                />
            </View>
            <StackedBar
                label={c.name}
                total={s.recipients}
                segments={progressSegments(s, {
                    read: t('dashboard.campaigns.counts.read'),
                    delivered: t('dashboard.campaigns.counts.delivered'),
                    sent: t('dashboard.campaigns.counts.sent'),
                    unknown: t('dashboard.campaigns.counts.unknown'),
                    failed: t('dashboard.campaigns.counts.failed'),
                    skipped: t('dashboard.campaigns.counts.skipped'),
                })}
            />
            <Text variant="caption" color="textMuted">
                {t('dashboard.campaigns.progress', {
                    percent: s.percent,
                    done: s.done,
                    total: s.recipients,
                })}
                {' · '}
                {meta.join(' · ')}
            </Text>
            {c.spam_errors > 0 ? (
                <Text variant="caption" color="danger">
                    {t('dashboard.campaigns.spam', { count: c.spam_errors })}
                </Text>
            ) : null}
            {c.paused_reason ? (
                <Text variant="caption" color="textMuted">
                    {c.paused_reason}
                </Text>
            ) : null}
            {sending && can('campaigns.pause') ? (
                <View style={{ alignSelf: 'flex-start' }}>
                    <Button
                        testID={`ops-pause-${c.id}`}
                        variant="secondary"
                        icon={PauseCircle}
                        label={
                            pause.isPending
                                ? t('dashboard.campaigns.pausing')
                                : t('dashboard.campaigns.pause')
                        }
                        loading={pause.isPending}
                        onPress={() =>
                            pause.mutate(c.id, {
                                onSuccess: () =>
                                    toast.show(
                                        t('dashboard.campaigns.paused'),
                                        'success',
                                    ),
                                onError: (err) =>
                                    toast.show(errorMessage(t, err), 'error'),
                            })
                        }
                    />
                </View>
            ) : null}
        </PressableScale>
    );
}

function Activity({ data }: { data: OpsOverview }) {
    const { t, intl } = useI18n();
    const now = useNow(60_000);
    const series = activitySeries(data.activity!.hours, new Date(now), intl);
    const sent = series.outbound.reduce((a, p) => a + p.value, 0);
    const received = series.inbound.reduce((a, p) => a + p.value, 0);
    return (
        <Block
            testID="dashboard-activity"
            title={t('dashboard.activity.title')}
        >
            <Text variant="caption" color="textMuted">
                {t('dashboard.activity.totals', { sent, received })}
            </Text>
            <LineChart
                label={t('dashboard.activity.title')}
                series={[
                    {
                        label: t('dashboard.activity.outbound'),
                        tone: 'primary',
                        data: series.outbound,
                    },
                    {
                        label: t('dashboard.activity.inbound'),
                        tone: 'ai',
                        data: series.inbound,
                    },
                ]}
            />
        </Block>
    );
}

function Conversations({ data }: { data: OpsOverview }) {
    const { t } = useI18n();
    const router = useRouter();
    const now = useNow();
    const c = data.conversations!;
    const units = {
        m: t('dashboard.units.m'),
        h: t('dashboard.units.h'),
        d: t('dashboard.units.d'),
    };
    const open = (id: string) => router.push(`/inbox/${id}` as never);
    const groups: {
        key: string;
        title: MessageKey;
        empty: MessageKey;
        rows: { id: string; name: string; sub: string; unread?: number }[];
    }[] = [
        {
            key: 'awaiting',
            title: 'dashboard.conversations.awaitingHuman',
            empty: 'dashboard.conversations.awaitingEmpty',
            rows: c.awaiting_human.map((x) => ({
                id: x.conversation_id,
                name: x.contact_name || x.phone_e164,
                sub: `${x.reason_detail || x.reason} · ${t(
                    'dashboard.conversations.waiting',
                    { time: waitingFor(x.escalated_at, now, units) },
                )}`,
            })),
        },
        {
            key: 'unassigned',
            title: 'dashboard.conversations.unassigned',
            empty: 'dashboard.conversations.unassignedEmpty',
            rows: c.unassigned.map((x) => ({
                id: x.conversation_id,
                name: x.contact_name || x.phone_e164,
                sub: t('dashboard.conversations.waiting', {
                    time: waitingFor(x.waiting_since, now, units),
                }),
                unread: x.unread_count,
            })),
        },
        {
            key: 'waiting',
            title: 'dashboard.conversations.waitingReply',
            empty: 'dashboard.conversations.waitingEmpty',
            rows: c.waiting_reply.map((x) => ({
                id: x.conversation_id,
                name: x.contact_name || x.phone_e164,
                sub: `${x.assignee_name ?? t('dashboard.conversations.nobody')} · ${t(
                    'dashboard.conversations.waiting',
                    { time: waitingFor(x.waiting_since, now, units) },
                )}`,
                unread: x.unread_count,
            })),
        },
    ];
    return (
        <>
            {groups.map((g) => (
                <Block
                    key={g.key}
                    testID={`dashboard-${g.key}`}
                    title={t(g.title)}
                >
                    {g.rows.length === 0 ? (
                        <Text color="textMuted">{t(g.empty)}</Text>
                    ) : (
                        g.rows
                            .slice(0, 5)
                            .map((r) => (
                                <ListRow
                                    key={r.id}
                                    title={r.name}
                                    subtitle={r.sub}
                                    trailing={
                                        r.unread ? (
                                            <Badge
                                                tone="primary"
                                                count={r.unread}
                                            />
                                        ) : undefined
                                    }
                                    chevron
                                    onPress={() => open(r.id)}
                                />
                            ))
                    )}
                </Block>
            ))}
            <Button
                variant="secondary"
                label={t('dashboard.conversations.all')}
                onPress={() => router.navigate('/inbox' as never)}
            />
        </>
    );
}

function Automations({ data }: { data: OpsOverview }) {
    const { t, intl } = useI18n();
    const router = useRouter();
    const a = data.automations!;
    const code = (c: string | null | undefined) =>
        c && c in codes
            ? t(`dashboard.automations.codes.${c}` as MessageKey)
            : '';
    const codes = {
        ai_disabled: 1,
        ai_not_configured: 1,
        ai_not_allowed: 1,
        ai_no_profile: 1,
        ai_error: 1,
        ai_credits_exhausted: 1,
        ai_not_in_plan: 1,
        retries_exhausted: 1,
        step_failed: 1,
    };
    return (
        <>
            <Block
                testID="dashboard-automations-running"
                title={t('dashboard.automations.running')}
            >
                {a.running.length === 0 ? (
                    <Text color="textMuted">
                        {t('dashboard.automations.runningEmpty')}
                    </Text>
                ) : (
                    a.running
                        .slice(0, 5)
                        .map((r) => (
                            <ListRow
                                key={r.id}
                                title={r.automation_name}
                                subtitle={`${formatWhen(r.at, intl)} · ${t(
                                    'dashboard.automations.steps',
                                    { count: r.steps_done ?? 0 },
                                )}`}
                                chevron
                                onPress={() =>
                                    router.push(
                                        `/automations/${r.automation_id}` as never,
                                    )
                                }
                            />
                        ))
                )}
            </Block>
            <Block
                testID="dashboard-automations-failed"
                title={t('dashboard.automations.failed')}
            >
                {a.failed.length === 0 ? (
                    <Text color="textMuted">
                        {t('dashboard.automations.failedEmpty')}
                    </Text>
                ) : (
                    a.failed
                        .slice(0, 5)
                        .map((r) => (
                            <ListRow
                                key={r.id}
                                title={r.automation_name}
                                subtitle={[
                                    formatWhen(r.at, intl),
                                    code(r.error_code) || r.error,
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                chevron
                                onPress={() =>
                                    router.push(
                                        `/automations/${r.automation_id}` as never,
                                    )
                                }
                            />
                        ))
                )}
            </Block>
        </>
    );
}

const SHORTCUTS = [
    'inbox',
    'campaigns',
    'templates',
    'automations',
    'assistant',
    'library',
] as const;

function Shortcuts() {
    const { t } = useI18n();
    const router = useRouter();
    const { colors, spacing, radius } = useTheme();
    const mods = useModules().filter((m) =>
        (SHORTCUTS as readonly string[]).includes(m.key),
    );
    if (mods.length === 0) return null;
    return (
        <Block testID="dashboard-shortcuts" title={t('dashboard.shortcuts')}>
            <View
                style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: spacing.sm,
                }}
            >
                {mods.map((m) => {
                    const Icon = m.locked ? Lock : m.icon;
                    return (
                        <PressableScale
                            key={m.key}
                            testID={`shortcut-${m.key}`}
                            role="button"
                            accessibilityLabel={
                                m.locked
                                    ? `${t(m.title)}, ${t('gates.locked')}`
                                    : t(m.title)
                            }
                            onPress={() =>
                                router.navigate(`/${m.key}` as never)
                            }
                            style={{
                                flexGrow: 1,
                                flexBasis: 120,
                                minHeight: 64,
                                padding: spacing.md,
                                gap: spacing.xs,
                                borderRadius: radius.lg,
                                backgroundColor: colors.primarySoft,
                            }}
                        >
                            <Icon
                                color={
                                    m.locked
                                        ? colors.textMuted
                                        : colors.onPrimarySoft
                                }
                                size={20}
                            />
                            <Text
                                variant="label"
                                numberOfLines={1}
                                style={{ color: colors.onPrimarySoft }}
                            >
                                {t(m.title)}
                            </Text>
                        </PressableScale>
                    );
                })}
            </View>
        </Block>
    );
}
