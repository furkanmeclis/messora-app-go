import { pausedReason, percent } from '@/features/campaigns/model';
import { Stack, useRouter } from 'expo-router';
import {
    Bot,
    CheckCircle2,
    FileText,
    Inbox,
    Info,
    Lock,
    Megaphone,
    Phone,
    ServerCrash,
    ShieldAlert,
    Signal,
    UserRoundX,
    Workflow,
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
import { en } from '@/i18n/messages/en';
import type { MessageKey } from '@/i18n/translate';
import { useModules } from '@/navigation/use-modules';
import { useRealtimeState } from '@/realtime/realtime';
import { LineChart, StackedBar } from '@/ui/charts';
import { OfflineBanner } from '@/ui/error-boundary';
import { useTimeZone } from '@/ui/date';
import {
    Avatar,
    BoxRow,
    BoxRows,
    CountBadge,
    GroupBox,
    MAX_FONT_SCALE,
    NativeButton,
    Pill,
    ScrollBody,
    SheetIcon,
    StateView,
    systemType,
    useToast,
} from '@/ui/kit';

import { useOpsLive, useOpsOverview, usePauseCampaign } from './api';
import {
    attentionOf,
    waitingCustomers,
    type AttentionItem,
    type NewsItem,
} from './attention';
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

/** A text link for a box's header ("All campaigns"). */
function HeaderLink({
    label,
    onPress,
    testID,
}: {
    label: string;
    onPress: () => void;
    testID?: string;
}) {
    const { colors } = useTheme();
    return (
        <Pressable testID={testID} role="button" hitSlop={12} onPress={onPress}>
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[systemType.subhead, { color: colors.primary }]}
            >
                {label}
            </Text>
        </Pressable>
    );
}

/** How many entries a list shows before "Show all". */
const FEW = 4;

/** The first few of `items`, and the button that shows or hides the rest. */
function useFew<T>(items: T[], testID: string) {
    const { t } = useI18n();
    const [all, setAll] = useState(false);
    return {
        rows: all ? items : items.slice(0, FEW),
        toggle:
            items.length > FEW ? (
                <HeaderLink
                    testID={testID}
                    label={
                        all
                            ? t('dashboard.showFewer')
                            : t('dashboard.showAll', { count: items.length })
                    }
                    onPress={() => setAll((x) => !x)}
                />
            ) : undefined,
    };
}

/**
 * The overview: first what someone has to act on, then the inbox and the
 * campaigns at a glance, who is waiting, what is being sent, and the day's
 * messages. Empty sections are left out. Two columns on wide windows.
 */
export function DashboardScreen() {
    const { t, locale, intl } = useI18n();
    const me = useMe();
    const ops = useOpsOverview();
    useOpsLive();
    const { colors, spacing } = useTheme();
    const { width } = useLayout();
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
        const { items, news } = attentionOf(t, locale, data, (iso) =>
            formatWhen(iso, intl),
        );
        const nothing =
            !data.campaigns &&
            !data.conversations &&
            !data.automations &&
            !data.alerts;
        const left = (
            <>
                <Attention
                    items={items}
                    protect={Boolean(me.data && !me.data.user.mfa_enabled)}
                    calm={!nothing}
                />
                {nothing ? (
                    <Body muted>{t('dashboard.nothingToShow')}</Body>
                ) : null}
                <Glance data={data} />
                {data.campaigns ? <Campaigns data={data} /> : null}
                {data.activity ? <Activity data={data} /> : null}
            </>
        );
        const right = (
            <>
                <Waiting data={data} />
                {data.automations ? <Automations data={data} /> : null}
                <News items={news} />
                <Shortcuts />
            </>
        );
        return wide ? (
            <View style={{ flexDirection: 'row', gap: spacing.xl }}>
                <View style={{ flex: 3, gap: spacing.xl }}>{left}</View>
                <View style={{ flex: 2, gap: spacing.xl }}>{right}</View>
            </View>
        ) : (
            <View style={{ gap: spacing.xl }}>
                {left}
                {right}
            </View>
        );
    })();

    return (
        <View testID="dashboard-screen" style={{ flex: 1 }}>
            <Stack.Screen
                options={{
                    title: t('dashboard.title'),
                    headerLargeTitle: Platform.OS === 'ios',
                }}
            />
            <ScrollBody
                grouped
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
                    <View style={{ gap: 4 }}>
                        <Text
                            role="heading"
                            numberOfLines={2}
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[systemType.title, { color: colors.text }]}
                        >
                            {firstName
                                ? t('dashboard.welcome', { name: firstName })
                                : t('dashboard.title')}
                        </Text>
                        <LiveLine />
                    </View>
                    <OfflineBanner />
                    {body}
                </View>
            </ScrollBody>
        </View>
    );
}

/** Whether the figures update by themselves: a dot and plain words. */
function LiveLine() {
    const { t } = useI18n();
    const state = useRealtimeState();
    const { colors } = useTheme();
    const dot =
        state === 'connected'
            ? colors.success
            : state === 'connecting'
              ? colors.textMuted
              : colors.warning;
    return (
        <View
            testID="dashboard-live"
            accessible
            accessibilityLiveRegion="polite"
            accessibilityLabel={t(`dashboard.live.${state}`)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
        >
            <View
                style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: dot,
                }}
            />
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.footnote,
                    { flex: 1, color: colors.textMuted },
                ]}
            >
                {t(`dashboard.live.${state}`)}
            </Text>
        </View>
    );
}

const ATTENTION_ICONS: Record<AttentionItem['kind'], LucideIcon> = {
    people: UserRoundX,
    account: Phone,
    quality: Signal,
    template: FileText,
    jobs: ServerCrash,
    ai: Bot,
    run: Workflow,
};

function Attention({
    items,
    protect,
    calm,
}: {
    items: AttentionItem[];
    /** The member has no second step yet. */
    protect: boolean;
    /** Say so when there is nothing to act on. */
    calm: boolean;
}) {
    const { t } = useI18n();
    const router = useRouter();
    const open = new Set(useModules().map((m) => m.key));
    const few = useFew(items, 'dashboard-attention-all');
    if (!items.length && !protect && !calm) return null;
    return (
        <GroupBox
            testID="dashboard-attention"
            title={
                items.length || protect
                    ? t('dashboard.attention.title')
                    : undefined
            }
            padded={false}
            right={few.toggle}
        >
            <BoxRows>
                {few.rows.map((x) => {
                    const to = x.to && open.has(x.to) ? x.to : undefined;
                    return (
                        <BoxRow
                            key={x.key}
                            testID={`attention-${x.key}`}
                            strong
                            title={x.title}
                            note={x.note}
                            leading={
                                <SheetIcon
                                    icon={ATTENTION_ICONS[x.kind]}
                                    tone={x.tone}
                                />
                            }
                            onPress={
                                to
                                    ? () => router.navigate(`/${to}` as never)
                                    : undefined
                            }
                        />
                    );
                })}
                {!items.length && calm ? (
                    <BoxRow
                        testID="dashboard-calm"
                        strong
                        title={t('dashboard.attention.calm')}
                        note={t('dashboard.attention.calmBody')}
                        leading={
                            <SheetIcon icon={CheckCircle2} tone="success" />
                        }
                    />
                ) : null}
                {protect ? (
                    <BoxRow
                        testID="dashboard-protect"
                        strong
                        title={t('dashboard.protect.title')}
                        note={t('dashboard.protect.body')}
                        noteLines={3}
                        leading={<SheetIcon icon={ShieldAlert} />}
                        onPress={() =>
                            router.push('/settings/security' as never)
                        }
                    />
                ) : null}
            </BoxRows>
        </GroupBox>
    );
}

/** The inbox and the campaigns in one big figure each, with the rest below. */
function Glance({ data }: { data: OpsOverview }) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const router = useRouter();
    const c = data.campaigns?.counts;
    const v = data.conversations;
    if (!c && !v) return null;
    return (
        <View
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}
        >
            {v ? (
                <GlanceCard
                    testID="glance-inbox"
                    icon={Inbox}
                    title={t('nav.inbox')}
                    value={v.waiting_reply_total}
                    label={t('dashboard.glance.waitingReply')}
                    rest={[
                        [v.awaiting_human_total, 'dashboard.glance.person'],
                        [v.unassigned_total, 'dashboard.glance.unassigned'],
                        [v.ai_active, 'dashboard.glance.ai'],
                    ]}
                    onPress={() => router.navigate('/inbox' as never)}
                />
            ) : null}
            {c ? (
                <GlanceCard
                    testID="glance-campaigns"
                    icon={Megaphone}
                    title={t('nav.campaigns')}
                    value={c.running + c.preparing}
                    label={t('dashboard.glance.sending')}
                    rest={[
                        [c.scheduled, 'dashboard.glance.scheduled'],
                        [c.paused, 'dashboard.glance.paused'],
                        [c.completed_today, 'dashboard.glance.finished'],
                    ]}
                    onPress={() => router.navigate('/campaigns' as never)}
                />
            ) : null}
        </View>
    );
}

function GlanceCard({
    icon: Icon,
    title,
    value,
    label,
    rest,
    onPress,
    testID,
}: {
    icon: LucideIcon;
    title: string;
    value: number;
    label: string;
    /** Further figures; zeros are left out. */
    rest: [number, MessageKey][];
    onPress: () => void;
    testID: string;
}) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const n = new Intl.NumberFormat(intl);
    const more = rest.filter(([x]) => x > 0);
    const ios = Platform.OS === 'ios';
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={[
                title,
                `${n.format(value)} ${label}`,
                ...more.map(([x, k]) => `${n.format(x)} ${t(k)}`),
            ].join(', ')}
            onPress={onPress}
            android_ripple={{ color: colors.border }}
            style={({ pressed }) => ({
                flexGrow: 1,
                flexBasis: 150,
                gap: 2,
                padding: spacing.lg,
                borderRadius: ios ? 12 : 16,
                borderWidth: ios ? 0 : 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
                overflow: 'hidden',
                opacity: pressed && ios ? 0.6 : 1,
            })}
        >
            <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
                <Icon color={colors.primary} size={16} />
                <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.footnote,
                        { flex: 1, color: colors.textMuted, fontWeight: '600' },
                    ]}
                >
                    {title}
                </Text>
            </View>
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={{
                    fontSize: 34,
                    lineHeight: 42,
                    fontWeight: '700',
                    fontVariant: ['tabular-nums'],
                    color: value > 0 ? colors.text : colors.textMuted,
                }}
            >
                {n.format(value)}
            </Text>
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[systemType.subhead, { color: colors.text }]}
            >
                {label}
            </Text>
            {more.length ? (
                <View style={{ gap: 2, marginTop: spacing.sm }}>
                    {more.map(([x, k]) => (
                        <Text
                            key={k}
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.footnote,
                                { color: colors.textMuted },
                            ]}
                        >
                            <Text
                                style={{
                                    color: colors.text,
                                    fontWeight: '600',
                                }}
                            >
                                {n.format(x)}
                            </Text>{' '}
                            {t(k)}
                        </Text>
                    ))}
                </View>
            ) : null}
        </Pressable>
    );
}

function Campaigns({ data }: { data: OpsOverview }) {
    const { t } = useI18n();
    const router = useRouter();
    const list = data.campaigns!.active;
    if (list.length === 0) return null;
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
            <BoxRows inset={16}>
                {list.map((c) => (
                    <CampaignRow key={c.id} c={c} />
                ))}
            </BoxRows>
        </GroupBox>
    );
}

function CampaignRow({ c }: { c: OpsCampaign }) {
    const { t, intl } = useI18n();
    const tz = useTimeZone();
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
                at: tz.format(c.scheduled_at),
            }),
        );
    const sending = c.status === 'running' || c.status === 'preparing';
    return (
        <View style={{ paddingBottom: spacing.md }}>
            <Pressable
                testID={`ops-campaign-${c.id}`}
                role="button"
                accessibilityLabel={`${c.name}, ${t(`dashboard.campaigns.status.${c.status}`)}, ${percent(s.percent / 100, intl)}`}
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
                {c.paused_reason ? (
                    <Body muted>{pausedReason(t, c.paused_reason)}</Body>
                ) : null}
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
    // An empty day needs no chart.
    if (sent + received === 0) return null;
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

/** Why the AI handed over (HandoffReason), as far as there are texts. */
const reasons = Object.keys(en.dashboard.reasons);

/** Who is waiting, whatever for: one list, each conversation once. */
function Waiting({ data }: { data: OpsOverview }) {
    const { t } = useI18n();
    const router = useRouter();
    const now = useNow();
    const list = waitingCustomers(data);
    const few = useFew(list, 'dashboard-waiting-all');
    if (!list.length) return null;
    const units = {
        m: t('dashboard.units.m'),
        h: t('dashboard.units.h'),
        d: t('dashboard.units.d'),
    };
    return (
        <GroupBox
            testID="dashboard-waiting"
            title={t('dashboard.waiting.title')}
            padded={false}
            right={few.toggle}
        >
            <BoxRows inset={68}>
                {few.rows.map((x) => {
                    const reason = `dashboard.reasons.${x.reason}`;
                    const why =
                        x.why === 'person'
                            ? t(
                                  (reasons.includes(x.reason ?? '')
                                      ? reason
                                      : 'dashboard.glance.person') as MessageKey,
                              )
                            : x.why === 'unassigned'
                              ? t('dashboard.waiting.unassigned')
                              : x.assignee
                                ? t('dashboard.waiting.with', {
                                      name: x.assignee,
                                  })
                                : t('dashboard.waiting.reply');
                    return (
                        <BoxRow
                            key={x.id}
                            testID={`waiting-${x.id}`}
                            title={x.name}
                            titleLines={1}
                            strong
                            note={`${why} · ${waitingFor(x.since, now, units)}`}
                            leading={<Avatar name={x.name} size={40} />}
                            trailing={
                                x.unread ? (
                                    <CountBadge count={x.unread} />
                                ) : undefined
                            }
                            onPress={() =>
                                router.push(`/inbox/${x.id}` as never)
                            }
                        />
                    );
                })}
            </BoxRows>
        </GroupBox>
    );
}

const RUN_CODES = [
    'ai_disabled',
    'ai_not_configured',
    'ai_not_allowed',
    'ai_no_profile',
    'ai_error',
    'ai_credits_exhausted',
    'ai_not_in_plan',
    'retries_exhausted',
    'step_failed',
];

function Automations({ data }: { data: OpsOverview }) {
    const { t, intl } = useI18n();
    const router = useRouter();
    const a = data.automations!;
    const open = (id: string) => router.push(`/automations/${id}` as never);
    return (
        <>
            <GroupBox
                testID="dashboard-automations-failed"
                title={t('dashboard.automations.failed')}
                padded={false}
            >
                {a.failed.length ? (
                    <BoxRows>
                        {a.failed.slice(0, 5).map((r) => (
                            <BoxRow
                                key={r.id}
                                title={r.automation_name}
                                note={`${t(
                                    `dashboard.automations.codes.${
                                        r.error_code &&
                                        RUN_CODES.includes(r.error_code)
                                            ? r.error_code
                                            : 'step_failed'
                                    }` as MessageKey,
                                )} · ${formatWhen(r.at, intl)}`}
                                leading={
                                    <SheetIcon icon={Workflow} tone="danger" />
                                }
                                onPress={() => open(r.automation_id)}
                            />
                        ))}
                    </BoxRows>
                ) : null}
            </GroupBox>
            <GroupBox
                testID="dashboard-automations-running"
                title={t('dashboard.automations.running')}
                padded={false}
            >
                {a.running.length ? (
                    <BoxRows>
                        {a.running.slice(0, 5).map((r) => (
                            <BoxRow
                                key={r.id}
                                title={r.automation_name}
                                note={`${t('dashboard.automations.steps', {
                                    count: r.steps_done ?? 0,
                                })} · ${formatWhen(r.at, intl)}`}
                                leading={<SheetIcon icon={Workflow} />}
                                onPress={() => open(r.automation_id)}
                            />
                        ))}
                    </BoxRows>
                ) : null}
            </GroupBox>
        </>
    );
}

/** What Meta reported that needs nobody. */
function News({ items }: { items: NewsItem[] }) {
    const { t } = useI18n();
    const few = useFew(items, 'dashboard-news-all');
    if (!items.length) return null;
    return (
        <GroupBox
            testID="dashboard-news"
            title={t('dashboard.news')}
            padded={false}
            right={few.toggle}
        >
            <BoxRows>
                {few.rows.map((x) => (
                    <BoxRow
                        key={x.key}
                        title={x.title}
                        note={x.note}
                        leading={
                            <SheetIcon
                                icon={
                                    x.tone === 'success' ? CheckCircle2 : Info
                                }
                                tone={
                                    x.tone === 'success' ? 'success' : 'neutral'
                                }
                            />
                        }
                    />
                ))}
            </BoxRows>
        </GroupBox>
    );
}

const SHORTCUTS = [
    'campaigns',
    'templates',
    'automations',
    'assistant',
    'library',
    'channels',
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
                                flexBasis: 96,
                                minHeight: 64,
                                padding: spacing.md,
                                gap: spacing.xs,
                                borderRadius: 12,
                                backgroundColor: colors.primarySoft,
                                alignItems: 'center',
                                justifyContent: 'center',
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
                                numberOfLines={2}
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.footnote,
                                    {
                                        color: colors.onPrimarySoft,
                                        fontWeight: '600',
                                        textAlign: 'center',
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
