import { Stack, useRouter } from 'expo-router';
import {
    AlertTriangle,
    ChevronRight,
    Lock,
    ShieldAlert,
    type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan, useMe } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { useModules } from '@/navigation/use-modules';
import { useRealtimeState } from '@/realtime/realtime';
import { Kpi, KpiGrid, LineChart, StackedBar } from '@/ui/charts';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    CellSeparator,
    CountBadge,
    GroupBox,
    MAX_FONT_SCALE,
    NativeButton,
    ScrollBody,
    StateView,
    systemType,
    useToast,
} from '@/ui/kit';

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

type PillTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';

/** A short status label in a soft capsule. */
function Pill({ label, tone = 'neutral' }: { label: string; tone?: PillTone }) {
    const { colors } = useTheme();
    const map: Record<PillTone, { bg: string; fg: string }> = {
        neutral: { bg: colors.surfaceSunken, fg: colors.textMuted },
        primary: { bg: colors.primarySoft, fg: colors.onPrimarySoft },
        success: { bg: colors.success, fg: colors.onSuccess },
        warning: { bg: colors.warning, fg: colors.onWarning },
        danger: { bg: colors.danger, fg: colors.onDanger },
    };
    return (
        <View
            style={{
                paddingHorizontal: 8,
                paddingVertical: 2,
                borderRadius: 10,
                backgroundColor: map[tone].bg,
            }}
        >
            <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.4}
                style={[
                    systemType.caption,
                    { color: map[tone].fg, fontWeight: '600' },
                ]}
            >
                {label}
            </Text>
        </View>
    );
}

/** Body text in the system type scale. */
function Body({
    children,
    muted,
    danger,
    style,
}: {
    children: ReactNode;
    muted?: boolean;
    danger?: boolean;
    style?: object;
}) {
    const { colors } = useTheme();
    return (
        <Text
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[
                muted || danger ? systemType.footnote : systemType.body,
                {
                    color: danger
                        ? colors.danger
                        : muted
                          ? colors.textMuted
                          : colors.text,
                },
                style,
            ]}
        >
            {children}
        </Text>
    );
}

/** An attention box (alerts, the 2FA reminder) with an optional action. */
function Notice({
    icon: Icon,
    tone,
    title,
    body,
    action,
    testID,
}: {
    icon: LucideIcon;
    tone: 'warning' | 'danger';
    title: string;
    body: string;
    action?: ReactNode;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    const tint = tone === 'danger' ? colors.danger : colors.warning;
    return (
        <View
            testID={testID}
            role="alert"
            style={{
                flexDirection: 'row',
                gap: spacing.md,
                padding: spacing.lg,
                borderRadius: Platform.OS === 'ios' ? 12 : 16,
                backgroundColor: colors.surface,
                borderLeftWidth: 4,
                borderLeftColor: tint,
            }}
        >
            <Icon color={tint} size={22} />
            <View style={{ flex: 1, gap: spacing.xs }}>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.headline, { color: colors.text }]}
                >
                    {title}
                </Text>
                <Body muted>{body}</Body>
                {action ? (
                    <View
                        style={{
                            alignSelf: 'flex-start',
                            marginTop: spacing.xs,
                        }}
                    >
                        {action}
                    </View>
                ) : null}
            </View>
        </View>
    );
}

/** A tappable row inside a `GroupBox` (padded={false}). */
function BoxRow({
    title,
    subtitle,
    trailing,
    onPress,
    testID,
}: {
    title: string;
    subtitle?: string;
    trailing?: ReactNode;
    onPress: () => void;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
            onPress={onPress}
            android_ripple={{ color: colors.border }}
            style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                minHeight: 52,
                paddingHorizontal: spacing.lg,
                paddingVertical: 10,
                backgroundColor:
                    pressed && Platform.OS === 'ios'
                        ? colors.surfaceSunken
                        : 'transparent',
            })}
        >
            <View style={{ flex: 1, gap: 2 }}>
                <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.body, { color: colors.text }]}
                >
                    {title}
                </Text>
                {subtitle ? (
                    <Text
                        numberOfLines={2}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted },
                        ]}
                    >
                        {subtitle}
                    </Text>
                ) : null}
            </View>
            {trailing}
            <ChevronRight color={colors.textMuted} size={16} />
        </Pressable>
    );
}

/** Rows with hairlines between them, or a muted line when empty. */
function BoxRows({
    empty,
    children,
}: {
    empty: string;
    children: ReactNode[];
}) {
    const { spacing } = useTheme();
    if (children.length === 0)
        return (
            <View style={{ padding: spacing.lg }}>
                <Body muted>{empty}</Body>
            </View>
        );
    return (
        <>
            {children.map((c, i) => (
                <View key={i}>
                    {i > 0 ? <CellSeparator inset={spacing.lg} /> : null}
                    {c}
                </View>
            ))}
        </>
    );
}

/** A text link for a box's header ("All campaigns"). */
function HeaderLink({
    label,
    onPress,
}: {
    label: string;
    onPress: () => void;
}) {
    const { colors } = useTheme();
    return (
        <Pressable role="button" hitSlop={8} onPress={onPress}>
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[systemType.subhead, { color: colors.primary }]}
            >
                {label}
            </Text>
        </Pressable>
    );
}

/**
 * The operations center (the panel's overview) under a native large
 * title: KPIs, alerts, live campaign progress, the inbox's waiting lists,
 * message activity, automations and shortcuts, with pull to refresh. Two
 * columns on wide windows.
 */
export function DashboardScreen() {
    const { t } = useI18n();
    const me = useMe();
    const ops = useOpsOverview();
    useOpsLive();
    const state = useRealtimeState();
    const { colors, spacing } = useTheme();
    const { width } = useLayout();
    const router = useRouter();
    const wide = width >= 900;
    const firstName = me.data?.user.name.split(' ')[0] ?? '';
    const data = ops.data;

    const body = (() => {
        if (ops.isPending) return <StateView kind="loading" />;
        if (ops.isError && !data)
            return (
                <StateView
                    kind="error"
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
                    <Body muted>{t('dashboard.nothingToShow')}</Body>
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
        <View testID="dashboard-screen" style={{ flex: 1 }}>
            <Stack.Screen
                options={{
                    title: t('dashboard.title'),
                    headerLargeTitle: Platform.OS === 'ios',
                    headerRight: () => (
                        <View
                            testID="dashboard-live"
                            accessibilityLiveRegion="polite"
                            accessible
                            accessibilityLabel={t(`dashboard.live.${state}`)}
                            style={{ maxWidth: 180 }}
                        >
                            <Pill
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
                    ),
                }}
            />
            <ScrollBody
                padded={false}
                refreshing={ops.isRefetching}
                onRefresh={() => void ops.refetch()}
            >
                <View
                    style={{
                        width: '100%',
                        maxWidth: 1200,
                        alignSelf: 'center',
                        paddingHorizontal: spacing.lg,
                        paddingTop: spacing.sm,
                        gap: spacing.lg,
                    }}
                >
                    <View style={{ gap: 2 }}>
                        <Text
                            role="heading"
                            numberOfLines={1}
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.headline,
                                { color: colors.text, flexShrink: 1 },
                            ]}
                        >
                            {firstName
                                ? t('dashboard.welcome', { name: firstName })
                                : t('dashboard.title')}
                        </Text>
                        <Body muted>{t('dashboard.subtitle')}</Body>
                    </View>
                    <OfflineBanner />
                    {me.data && !me.data.user.mfa_enabled ? (
                        <Notice
                            testID="dashboard-protect"
                            tone="warning"
                            icon={ShieldAlert}
                            title={t('dashboard.protect.title')}
                            body={t('dashboard.protect.body')}
                            action={
                                <NativeButton
                                    testID="dashboard-protect-open"
                                    variant="outlined"
                                    label={t('dashboard.protect.action')}
                                    onPress={() =>
                                        router.push(
                                            '/settings/security' as never,
                                        )
                                    }
                                />
                            }
                        />
                    ) : null}
                    {body}
                </View>
            </ScrollBody>
        </View>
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
        <Notice
            testID="dashboard-alerts"
            tone="danger"
            icon={AlertTriangle}
            title={`${t('dashboard.alerts.title')} (${items.length})`}
            body={items.join('\n')}
            action={
                showChannels ? (
                    <NativeButton
                        testID="dashboard-alerts-channels"
                        variant="outlined"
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
        <GroupBox
            testID="dashboard-campaigns"
            title={t('dashboard.campaigns.title')}
            padded={false}
            right={
                <HeaderLink
                    label={t('dashboard.campaigns.all')}
                    onPress={() => router.navigate('/campaigns' as never)}
                />
            }
        >
            <BoxRows empty={t('dashboard.campaigns.empty')}>
                {list.map((c) => (
                    <CampaignRow key={c.id} c={c} />
                ))}
            </BoxRows>
        </GroupBox>
    );
}

function CampaignRow({ c }: { c: OpsCampaign }) {
    const { t, intl } = useI18n();
    const can = useCan();
    const router = useRouter();
    const toast = useToast();
    const pause = usePauseCampaign();
    const { spacing, colors } = useTheme();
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
        <View style={{ paddingBottom: spacing.md }}>
            <Pressable
                testID={`ops-campaign-${c.id}`}
                role="button"
                accessibilityLabel={`${c.name}, ${t(`dashboard.campaigns.status.${c.status}`)}, ${s.percent}%`}
                onPress={() => router.push(`/campaigns/${c.id}` as never)}
                style={({ pressed }) => ({
                    gap: spacing.xs,
                    paddingHorizontal: spacing.lg,
                    paddingTop: spacing.md,
                    backgroundColor:
                        pressed && Platform.OS === 'ios'
                            ? colors.surfaceSunken
                            : 'transparent',
                })}
            >
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                    }}
                >
                    <Text
                        numberOfLines={1}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.bodyStrong,
                            { flex: 1, color: colors.text },
                        ]}
                    >
                        {c.name}
                    </Text>
                    <Pill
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
                <Body muted>
                    {t('dashboard.campaigns.progress', {
                        percent: s.percent,
                        done: s.done,
                        total: s.recipients,
                    })}
                    {' · '}
                    {meta.join(' · ')}
                </Body>
                {c.spam_errors > 0 ? (
                    <Body danger>
                        {t('dashboard.campaigns.spam', {
                            count: c.spam_errors,
                        })}
                    </Body>
                ) : null}
                {c.paused_reason ? <Body muted>{c.paused_reason}</Body> : null}
            </Pressable>
            {sending && can('campaigns.pause') ? (
                <View
                    style={{
                        alignSelf: 'flex-start',
                        paddingHorizontal: spacing.lg,
                        paddingTop: spacing.sm,
                    }}
                >
                    <NativeButton
                        testID={`ops-pause-${c.id}`}
                        variant="outlined"
                        label={t('dashboard.campaigns.pause')}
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
        </View>
    );
}

function Activity({ data }: { data: OpsOverview }) {
    const { t, intl } = useI18n();
    const now = useNow(60_000);
    const series = activitySeries(data.activity!.hours, new Date(now), intl);
    const sent = series.outbound.reduce((a, p) => a + p.value, 0);
    const received = series.inbound.reduce((a, p) => a + p.value, 0);
    return (
        <GroupBox
            testID="dashboard-activity"
            title={t('dashboard.activity.title')}
            footer={t('dashboard.activity.totals', { sent, received })}
        >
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
        </GroupBox>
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
            {groups.map((g, i) => (
                <GroupBox
                    key={g.key}
                    testID={`dashboard-${g.key}`}
                    title={t(g.title)}
                    padded={false}
                    right={
                        i === 0 ? (
                            <HeaderLink
                                label={t('dashboard.conversations.all')}
                                onPress={() =>
                                    router.navigate('/inbox' as never)
                                }
                            />
                        ) : undefined
                    }
                >
                    <BoxRows empty={t(g.empty)}>
                        {g.rows.slice(0, 5).map((r) => (
                            <BoxRow
                                key={r.id}
                                title={r.name}
                                subtitle={r.sub}
                                trailing={
                                    r.unread ? (
                                        <CountBadge count={r.unread} />
                                    ) : undefined
                                }
                                onPress={() => open(r.id)}
                            />
                        ))}
                    </BoxRows>
                </GroupBox>
            ))}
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
    const open = (id: string) => router.push(`/automations/${id}` as never);
    return (
        <>
            <GroupBox
                testID="dashboard-automations-running"
                title={t('dashboard.automations.running')}
                padded={false}
            >
                <BoxRows empty={t('dashboard.automations.runningEmpty')}>
                    {a.running.slice(0, 5).map((r) => (
                        <BoxRow
                            key={r.id}
                            title={r.automation_name}
                            subtitle={`${formatWhen(r.at, intl)} · ${t(
                                'dashboard.automations.steps',
                                { count: r.steps_done ?? 0 },
                            )}`}
                            onPress={() => open(r.automation_id)}
                        />
                    ))}
                </BoxRows>
            </GroupBox>
            <GroupBox
                testID="dashboard-automations-failed"
                title={t('dashboard.automations.failed')}
                padded={false}
            >
                <BoxRows empty={t('dashboard.automations.failedEmpty')}>
                    {a.failed.slice(0, 5).map((r) => (
                        <BoxRow
                            key={r.id}
                            title={r.automation_name}
                            subtitle={[
                                formatWhen(r.at, intl),
                                code(r.error_code) || r.error,
                            ]
                                .filter(Boolean)
                                .join(' · ')}
                            onPress={() => open(r.automation_id)}
                        />
                    ))}
                </BoxRows>
            </GroupBox>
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
    const { colors, spacing } = useTheme();
    const mods = useModules().filter((m) =>
        (SHORTCUTS as readonly string[]).includes(m.key),
    );
    if (mods.length === 0) return null;
    return (
        <GroupBox testID="dashboard-shortcuts" title={t('dashboard.shortcuts')}>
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
                        <Pressable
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
                            style={({ pressed }) => ({
                                flexGrow: 1,
                                flexBasis: 120,
                                minHeight: 64,
                                padding: spacing.md,
                                gap: spacing.xs,
                                borderRadius: 12,
                                backgroundColor: colors.primarySoft,
                                opacity: pressed ? 0.8 : 1,
                            })}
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
                                numberOfLines={1}
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.subhead,
                                    {
                                        color: colors.onPrimarySoft,
                                        fontWeight: '600',
                                    },
                                ]}
                            >
                                {t(m.title)}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>
        </GroupBox>
    );
}
