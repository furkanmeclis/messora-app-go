import { pausedReason, percent, resendText } from '@/features/campaigns/model';
import { Stack, useRouter } from 'expo-router';
import {
    Bot,
    CheckCircle2,
    FileText,
    Info,
    Megaphone,
    Minus,
    Phone,
    ServerCrash,
    Settings2,
    ShieldAlert,
    Signal,
    TrendingDown,
    TrendingUp,
    UserRoundX,
    Users,
    Workflow,
    type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi, useCan, useMe } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { openWeb } from '@/features/settings/common';
import { useI18n } from '@/i18n/i18n';
import { ModuleTiles } from '@/navigation/module-tiles';
import type { ModuleKey } from '@/navigation/modules';
import { useModules } from '@/navigation/use-modules';
import { useRealtimeState } from '@/realtime/realtime';
import { StackedBar } from '@/ui/charts';
import { OfflineBanner } from '@/ui/error-boundary';
import { useTimeZone } from '@/ui/date';
import {
    BoxRow,
    BoxRows,
    GroupBox,
    MAX_FONT_SCALE,
    NativeButton,
    Pill,
    ScrollBody,
    SheetIcon,
    StateView,
    systemType,
    useToast,
    hasLargeTitle,
} from '@/ui/kit';
import { useAppearance } from '@/workspace/brand';

import {
    useOpsLive,
    useOpsOverview,
    useOpsRefresh,
    usePauseCampaign,
} from './api';
import {
    attentionOf,
    dayPart,
    summaryClause,
    waitingCount,
    type AttentionItem,
    type NewsItem,
} from './attention';
import { figureView, homeFigures, type Figure } from './figures';
import {
    formatDuration,
    progressSegments,
    summarize,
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
 * The overview, aligned with the web home: a heading that says how many
 * things wait and one sentence about the day, then what waits (danger,
 * warning, then the 2FA and setup reminders), the week's figures, the
 * campaigns being sent and Meta's news. Two columns on wide windows.
 */
export function DashboardScreen() {
    const { t, locale, intl } = useI18n();
    const me = useMe();
    const { ws } = useApi();
    const tz = useTimeZone();
    const ops = useOpsOverview();
    const refresh = useOpsRefresh();
    useOpsLive();
    const appearance = useAppearance(ws);
    const now = useNow();
    const { colors, spacing } = useTheme();
    const { width } = useLayout();
    const wide = width >= 900;
    const firstName = me.data?.user.name.trim().split(/\s+/)[0] ?? '';
    const data = ops.data;
    const owner = me.data?.user.role.key === 'owner';
    const attention = data
        ? attentionOf(t, locale, data, (iso) => formatWhen(iso, intl), {
              mfaEnabled: me.data?.user.mfa_enabled ?? true,
              // The owner finishes the setup, in the web panel.
              setupCompleted: owner
                  ? (appearance.data?.setup_completed ?? null)
                  : null,
              now,
          })
        : undefined;
    const waiting = attention ? waitingCount(attention.items) : 0;
    const part = dayPart(now, tz.zone);
    const greeting = firstName
        ? t(`dashboard.greeting.${part}`, { name: firstName })
        : t(`dashboard.greetingPlain.${part}`);
    const heading = !data
        ? t('dashboard.title')
        : waiting > 0
          ? t('dashboard.heading.waiting', { greeting, count: waiting })
          : t('dashboard.heading.calm', { greeting });
    const summary = data ? summaryClause(data, t, now) : null;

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
        if (!data || !attention) return null;
        const nothing =
            !data.campaigns &&
            !data.conversations &&
            !data.automations &&
            !data.alerts;
        const left = (
            <>
                <Attention items={attention.items} calm={!nothing} />
                {nothing ? (
                    <Body muted>{t('dashboard.nothingToShow')}</Body>
                ) : null}
                <Figures figures={homeFigures(data.pulse)} />
                {data.campaigns ? <Campaigns data={data} /> : null}
            </>
        );
        const right = (
            <>
                <News items={attention.news} />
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
                    headerLargeTitle: hasLargeTitle(t('dashboard.title')),
                }}
            />
            <ScrollBody
                grouped
                padded={false}
                refreshing={ops.isRefetching}
                onRefresh={() => void refresh()}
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
                            testID="dashboard-heading"
                            role="heading"
                            numberOfLines={3}
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[systemType.title, { color: colors.text }]}
                        >
                            {heading}
                        </Text>
                        {summary ? (
                            <Text
                                testID="dashboard-summary"
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.subhead,
                                    { color: colors.textMuted },
                                ]}
                            >
                                {summary}
                            </Text>
                        ) : null}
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
    unassigned: Users,
    account: Phone,
    quality: Signal,
    template: FileText,
    budget: Bot,
    campaign: Megaphone,
    runs: Workflow,
    jobs: ServerCrash,
    mfa: ShieldAlert,
    setup: Settings2,
};

const TONE_ICON = {
    danger: 'danger',
    warning: 'warning',
    info: 'primary',
} as const;

/**
 * What waits, ranked like the web home. Without a danger or warning row a
 * calm line says so above the reminders (2FA, setup), which never count.
 */
function Attention({
    items,
    calm,
}: {
    items: AttentionItem[];
    /** Say so when there is nothing to act on. */
    calm: boolean;
}) {
    const { t } = useI18n();
    const router = useRouter();
    const { ws } = useApi();
    const open = new Set<ModuleKey>(useModules().map((m) => m.key));
    const few = useFew(items, 'dashboard-attention-all');
    const quiet = waitingCount(items) === 0;
    if (!items.length && !calm) return null;
    const press = (x: AttentionItem) => {
        if (x.web) return () => void openWeb(ws, x.web!);
        if (x.to && !open.has(x.to)) return undefined;
        if (x.to) return () => router.navigate((x.path ?? `/${x.to}`) as never);
        return x.path ? () => router.push(x.path as never) : undefined;
    };
    return (
        <GroupBox
            testID="dashboard-attention"
            title={items.length ? t('dashboard.attention.title') : undefined}
            padded={false}
            right={few.toggle}
        >
            <BoxRows>
                {quiet && calm ? (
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
                {few.rows.map((x) => (
                    <BoxRow
                        key={x.key}
                        testID={`attention-${x.key}`}
                        strong
                        title={x.title}
                        note={x.note}
                        noteLines={x.tone === 'info' ? 3 : undefined}
                        leading={
                            <SheetIcon
                                icon={ATTENTION_ICONS[x.kind]}
                                tone={TONE_ICON[x.tone]}
                            />
                        }
                        onPress={press(x)}
                    />
                ))}
            </BoxRows>
        </GroupBox>
    );
}

/** The week's figures against the week before; zeros are left out. */
function Figures({ figures }: { figures: Figure[] }) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    if (!figures.length) return null;
    return (
        <GroupBox
            testID="dashboard-figures"
            title={t('dashboard.figures.title')}
            footer={t('dashboard.figures.compare')}
            padded={false}
        >
            <View
                style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: spacing.md,
                    padding: spacing.md,
                }}
            >
                {figures.map((f) => (
                    <FigureTile key={f.key} f={f} />
                ))}
            </View>
        </GroupBox>
    );
}

function FigureTile({ f }: { f: Figure }) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const v = figureView(f, t, intl, (s) =>
        formatDuration(s, {
            s: t('dashboard.units.s'),
            m: t('dashboard.units.m'),
            h: t('dashboard.units.h'),
        }),
    );
    const label = t(`dashboard.figures.${f.key}`);
    const color =
        v.tone === 'good'
            ? colors.success
            : v.tone === 'bad'
              ? colors.danger
              : colors.textMuted;
    const Arrow =
        v.direction === 'up'
            ? TrendingUp
            : v.direction === 'down'
              ? TrendingDown
              : Minus;
    return (
        <View
            testID={`figure-${f.key}`}
            accessible
            accessibilityLabel={[label, v.value, v.change]
                .filter(Boolean)
                .join(', ')}
            style={{ flexGrow: 1, flexBasis: 140, gap: 2, padding: spacing.sm }}
        >
            <Text
                numberOfLines={2}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[systemType.footnote, { color: colors.textMuted }]}
            >
                {label}
            </Text>
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={{
                    fontSize: 28,
                    lineHeight: 34,
                    fontWeight: '700',
                    fontVariant: ['tabular-nums'],
                    color: colors.text,
                }}
            >
                {v.value}
            </Text>
            {v.change ? (
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                    }}
                >
                    <Arrow color={color} size={14} />
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[systemType.footnote, { color }]}
                    >
                        {v.change}
                    </Text>
                </View>
            ) : null}
        </View>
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
    const running = c.status === 'running' && !s.resendsOnly;
    const status =
        c.status === 'running' && s.resendsOnly
            ? t('campaigns.resends.status')
            : t(`dashboard.campaigns.status.${c.status}`);
    const resends = resendText(t, s.waiting, c.progress?.next_retry_at, (at) =>
        tz.format(at),
    );
    const meta: string[] = [c.display_phone_number];
    if (running && c.send_rate)
        meta.push(
            t('dashboard.campaigns.rate', {
                rate: new Intl.NumberFormat(intl, {
                    maximumFractionDigits: 1,
                }).format(c.send_rate),
            }),
        );
    if (running && c.eta_seconds != null)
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
                accessibilityLabel={`${c.name}, ${status}, ${percent(s.percent / 100, intl)}${resends ? `, ${resends}` : ''}`}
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
                            sending && !s.resendsOnly
                                ? 'primary'
                                : c.status.startsWith('paused')
                                  ? 'warning'
                                  : 'neutral'
                        }
                        label={status}
                    />
                </View>
                <StackedBar
                    label={c.name}
                    total={s.round}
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
                        total: s.round,
                    })}
                    {' · '}
                    {meta.join(' · ')}
                </Body>
                {resends ? <Body muted>{resends}</Body> : null}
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

const SHORTCUTS: ModuleKey[] = [
    'campaigns',
    'templates',
    'automations',
    'assistant',
    'library',
    'channels',
];

function Shortcuts() {
    const { t } = useI18n();
    return (
        <GroupBox testID="dashboard-shortcuts" title={t('dashboard.shortcuts')}>
            <ModuleTiles keys={SHORTCUTS} />
        </GroupBox>
    );
}
