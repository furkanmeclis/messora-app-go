import { beforeUppercase } from '@/i18n/text';
import { Stack, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import {
    ArrowRightLeft,
    AtSign,
    Clock,
    Ticket,
    Bell,
    CheckCheck,
    CircleCheck,
    CircleX,
    ClipboardCheck,
    ExternalLink,
    FileCheck,
    FileDown,
    FileX,
    Gauge,
    Hand,
    Inbox,
    LayoutTemplate,
    LifeBuoy,
    Megaphone,
    MessageCircle,
    MessageCircleQuestion,
    Settings2,
    ShieldAlert,
    Tag,
    Unplug,
    UserCheck,
    Users,
    Workflow,
    type LucideIcon,
} from 'lucide-react-native';
import { memo, useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { OraMono } from '@/features/assistant/ora-icon';
import { useI18n } from '@/i18n/i18n';
import { routeForPath } from '@/navigation/deep-links';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    Cell,
    ContextMenu,
    HeaderButton,
    MAX_FONT_SCALE,
    NativeList,
    Segmented,
    SheetIcon,
    SwipeCell,
    systemType,
    useToast,
    type IconTone,
    type MenuItem,
    type SwipeAction,
    tabTitleOptions,
} from '@/ui/kit';

import { useMarkRead, useNotificationList, useNotificationsLive } from './api';
import {
    groupByDay,
    isBillingLink,
    mergePages,
    shortLinks,
    type DayGroup,
    type NotificationItem,
} from './model';
import { PushPermissionBanner } from './push-banner';

type Look = { icon: LucideIcon; tone: IconTone };

/** Each kind of notification looks like what happened. */
const KINDS: Record<string, Look> = {
    'conversation.assigned': { icon: UserCheck, tone: 'primary' },
    'conversation.message': { icon: MessageCircle, tone: 'primary' },
    'conversation.handoff': { icon: Hand, tone: 'warning' },
    'conversation.waiting': { icon: Clock, tone: 'warning' },
    'conversation.ai_handoff': { icon: Hand, tone: 'warning' },
    'conversation.unassigned': { icon: Hand, tone: 'warning' },
    'conversation.bulk_handover': { icon: ArrowRightLeft, tone: 'primary' },
    'note.mention': { icon: AtSign, tone: 'primary' },
    'campaign.awaiting_approval': { icon: ClipboardCheck, tone: 'warning' },
    'campaign.finished': { icon: CircleCheck, tone: 'success' },
    'campaign.failed': { icon: CircleX, tone: 'danger' },
    'campaign.resumed': { icon: CircleCheck, tone: 'success' },
    'campaign.category_changed': { icon: Tag, tone: 'warning' },
    'campaign.not_resumed': { icon: CircleX, tone: 'danger' },
    'template.approved': { icon: LayoutTemplate, tone: 'success' },
    'template.rejected': { icon: LayoutTemplate, tone: 'danger' },
    'template.paused': { icon: LayoutTemplate, tone: 'warning' },
    'template.disabled': { icon: LayoutTemplate, tone: 'danger' },
    'template.quality_dropped': { icon: Gauge, tone: 'warning' },
    'template.category_changed': { icon: Tag, tone: 'warning' },
    'import.finished': { icon: FileDown, tone: 'success' },
    'assistant.team_question': { icon: MessageCircleQuestion, tone: 'warning' },
    'assistant.colleague_question': {
        icon: MessageCircleQuestion,
        tone: 'warning',
    },
    'assistant.colleague_answer': { icon: MessageCircle, tone: 'success' },
    'answer_review.on': { icon: ClipboardCheck, tone: 'primary' },
    'answer_review.objection': { icon: ClipboardCheck, tone: 'warning' },
    'answer_review.decided': { icon: ClipboardCheck, tone: 'primary' },
    'assistant.file_ready': { icon: FileCheck, tone: 'success' },
    'assistant.file_failed': { icon: FileX, tone: 'danger' },
    'routine.summary': { icon: OraMono, tone: 'primary' },
    'routine.result': { icon: OraMono, tone: 'success' },
    'routine.suggestions': { icon: OraMono, tone: 'primary' },
    'routine.problem': { icon: OraMono, tone: 'warning' },
    'automation.failed': { icon: Workflow, tone: 'danger' },
    'channel.disconnected': { icon: Unplug, tone: 'danger' },
    'channel.sync_failed': { icon: Unplug, tone: 'warning' },
    'support.reply': { icon: LifeBuoy, tone: 'primary' },
    'security.new_login': { icon: ShieldAlert, tone: 'warning' },
    'approval.requested': { icon: ClipboardCheck, tone: 'warning' },
    'approval.decided': { icon: ClipboardCheck, tone: 'primary' },
    'conversation.transferred_in': { icon: ArrowRightLeft, tone: 'primary' },
    'conversation.window_closing': { icon: Clock, tone: 'warning' },
    'note.department_mention': { icon: AtSign, tone: 'primary' },
    'ticket.assigned': { icon: Ticket, tone: 'primary' },
    'ticket.customer_replied': { icon: Ticket, tone: 'primary' },
    'sla.warning': { icon: Clock, tone: 'warning' },
    'sla.breached': { icon: Clock, tone: 'danger' },
};

/** A kind this version does not know, by its area. */
const CATEGORIES: Record<string, Look> = {
    inbox: { icon: Inbox, tone: 'primary' },
    campaigns: { icon: Megaphone, tone: 'primary' },
    templates: { icon: LayoutTemplate, tone: 'primary' },
    automations: { icon: Workflow, tone: 'primary' },
    channels: { icon: Unplug, tone: 'primary' },
    contacts: { icon: Users, tone: 'primary' },
    support: { icon: LifeBuoy, tone: 'primary' },
    security: { icon: ShieldAlert, tone: 'warning' },
    approvals: { icon: ClipboardCheck, tone: 'primary' },
    compliance: { icon: ShieldAlert, tone: 'warning' },
    assistant: { icon: OraMono, tone: 'primary' },
    routines: { icon: OraMono, tone: 'primary' },
};

export function notificationLook(kind: string, category: string): Look {
    return (
        KINDS[kind] ?? CATEGORIES[category] ?? { icon: Bell, tone: 'primary' }
    );
}

/** "14:32" today, "28 Nov 14:32" before. */
export function formatWhen(iso: string, intl: string, now = new Date()) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const sameDay = d.toDateString() === now.toDateString();
    return new Intl.DateTimeFormat(
        intl,
        sameDay
            ? { hour: '2-digit', minute: '2-digit' }
            : {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
              },
    ).format(d);
}

type Row =
    | { type: 'day'; key: string; title: string }
    | { type: 'item'; key: string; item: NotificationItem };

/**
 * The in-app notification center: a native large title with mark-all-read
 * and settings, an All/Unread switch, then the notifications newest first
 * under sticky day headers, live through the realtime connection. A tap
 * marks one read and opens the screen it is about (or the web panel when
 * the app has none); swipe or long press to mark it read. `pushed`: over
 * the tabs with a back button, not a tab's first screen.
 */
export function NotificationCenter({ pushed }: { pushed?: boolean }) {
    const { t, intl } = useI18n();
    const router = useRouter();
    const toast = useToast();
    const { ws } = useApi();
    const { spacing } = useTheme();
    const [filter, setFilter] = useState<'all' | 'unread'>('all');
    useNotificationsLive();
    const list = useNotificationList(filter === 'unread');
    const { one, all } = useMarkRead();
    const items = useMemo(
        () => mergePages(list.data?.pages ?? []),
        [list.data],
    );
    const unread = list.data?.pages[0]?.unread_count ?? 0;
    const { rows, sticky } = useMemo(() => {
        const out: Row[] = [];
        const idx: number[] = [];
        for (const g of groupByDay(items, new Date())) {
            idx.push(out.length);
            out.push({
                type: 'day',
                key: `day-${g.group}`,
                title: t(`notifications.${g.group satisfies DayGroup}`),
            });
            for (const n of g.items)
                out.push({ type: 'item', key: n.id, item: n });
        }
        return { rows: out, sticky: idx };
    }, [items, t]);

    const open = (n: NotificationItem) => {
        if (!n.read) one.mutate(n.id);
        if (!n.link || isBillingLink(n.link)) return;
        const route = routeForPath(n.link);
        if (route.native)
            router.push(route.href as never, { withAnchor: true });
        else
            void WebBrowser.openBrowserAsync(
                `${ws.origin}${n.link.startsWith('/') ? n.link : '/notifications'}`,
            );
    };

    const markAll = () =>
        all.mutate(undefined, {
            onSuccess: () =>
                toast.show(t('notifications.markedAllRead'), 'success'),
            onError: (err) => toast.show(errorMessage(t, err), 'error'),
        });

    const header = (
        <View>
            <OfflineBanner />
            <PushPermissionBanner />
            <View
                style={{
                    paddingHorizontal: spacing.lg,
                    paddingVertical: spacing.sm,
                    gap: spacing.sm,
                }}
            >
                <Segmented
                    testID="notifications-filter"
                    label={t('notifications.filter')}
                    value={filter}
                    onChange={setFilter}
                    options={[
                        { value: 'all', label: t('notifications.all') },
                        {
                            value: 'unread',
                            label:
                                unread > 0
                                    ? `${t('notifications.unreadOnly')} (${unread})`
                                    : t('notifications.unreadOnly'),
                        },
                    ]}
                />
            </View>
        </View>
    );

    return (
        <View testID="notifications-screen" style={{ flex: 1 }}>
            <Stack.Screen
                options={{
                    ...(pushed
                        ? { title: t('notifications.title') }
                        : tabTitleOptions(t('notifications.title'))),
                    headerRight: () => (
                        <View style={{ flexDirection: 'row', gap: 4 }}>
                            {unread > 0 ? (
                                <HeaderButton
                                    testID="notifications-read-all"
                                    icon={CheckCheck}
                                    label={t('notifications.markAllRead')}
                                    onPress={() => {
                                        if (!all.isPending) markAll();
                                    }}
                                />
                            ) : null}
                            <HeaderButton
                                testID="notifications-preferences"
                                icon={Settings2}
                                label={t('notifications.preferences')}
                                onPress={() =>
                                    router.push(
                                        '/notifications/preferences' as never,
                                    )
                                }
                            />
                        </View>
                    ),
                }}
            />
            <NativeList
                testID="notifications-list"
                query={list}
                data={rows}
                keyExtractor={(r) => r.key}
                getItemType={(r) => r.type}
                stickyHeaderIndices={sticky}
                header={header}
                separatorInset={null}
                empty={{
                    icon: Bell,
                    title: t('notifications.emptyTitle'),
                    body:
                        filter === 'unread'
                            ? t('notifications.emptyUnread')
                            : t('notifications.emptyBody'),
                }}
                renderItem={({ item: r }) =>
                    r.type === 'day' ? (
                        <DayHeader title={r.title} />
                    ) : (
                        <NotificationRow
                            item={r.item}
                            when={formatWhen(r.item.updated_at, intl)}
                            onPress={open}
                            onRead={(n) => one.mutate(n.id)}
                        />
                    )
                }
            />
        </View>
    );
}

function DayHeader({ title }: { title: string }) {
    const { colors, spacing } = useTheme();
    const { locale } = useI18n();
    return (
        <Text
            role="heading"
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[
                systemType.footnote,
                {
                    color: colors.textMuted,
                    fontWeight: '600',
                    textTransform: 'uppercase',
                    paddingHorizontal: spacing.lg,
                    paddingTop: spacing.md,
                    paddingBottom: spacing.xs,
                    backgroundColor: colors.background,
                },
            ]}
        >
            {beforeUppercase(title, locale)}
        </Text>
    );
}

const NotificationRow = memo(function NotificationRow({
    item,
    when,
    onPress,
    onRead,
}: {
    item: NotificationItem;
    when: string;
    onPress: (n: NotificationItem) => void;
    onRead: (n: NotificationItem) => void;
}) {
    const { t } = useI18n();
    const { colors } = useTheme();
    const web =
        Boolean(item.link) &&
        !isBillingLink(item.link) &&
        !routeForPath(item.link).native;
    const coalesced =
        item.count > 1
            ? t('notifications.coalesced', { count: item.count - 1 })
            : null;
    const look = notificationLook(item.kind, item.category);
    const text = item.body ? shortLinks(item.body) : '';
    const label = [
        item.read ? null : t('notifications.unread'),
        item.title,
        text,
        coalesced,
        when,
        web ? t('notifications.opensInWeb') : null,
    ]
        .filter(Boolean)
        .join(', ');
    const leading: SwipeAction[] = item.read
        ? []
        : [
              {
                  key: 'read',
                  label: t('notifications.markRead'),
                  icon: CheckCheck,
                  color: colors.primary,
                  onPress: () => onRead(item),
              },
          ];
    const menu: MenuItem[] = [
        { id: 'open', title: t('common.open'), icon: 'arrow.up.right' },
        {
            id: 'read',
            title: t('notifications.markRead'),
            icon: 'checkmark.circle',
            hidden: item.read,
        },
    ];
    const subtitle = (
        <View style={{ gap: 2 }}>
            {text ? (
                <Text
                    numberOfLines={3}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.subhead, { color: colors.textMuted }]}
                >
                    {text}
                </Text>
            ) : null}
            {coalesced || web ? (
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                    }}
                >
                    {coalesced ? (
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.footnote,
                                { color: colors.primary },
                            ]}
                        >
                            {coalesced}
                        </Text>
                    ) : null}
                    {web ? (
                        <>
                            <ExternalLink color={colors.textMuted} size={12} />
                            <Text
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.footnote,
                                    { color: colors.textMuted },
                                ]}
                            >
                                {t('notifications.opensInWeb')}
                            </Text>
                        </>
                    ) : null}
                </View>
            ) : null}
        </View>
    );
    return (
        <SwipeCell leading={leading}>
            <ContextMenu
                items={menu}
                title={item.title}
                onSelect={(id) =>
                    id === 'read' ? onRead(item) : onPress(item)
                }
            >
                {({ onLongPress }) => (
                    <Cell
                        testID={`notification-${item.id}`}
                        leading={
                            <SheetIcon
                                icon={look.icon}
                                tone={item.read ? 'neutral' : look.tone}
                            />
                        }
                        title={shortLinks(item.title)}
                        strong={!item.read}
                        meta={when}
                        metaAccent={!item.read}
                        subtitle={subtitle}
                        accessories={
                            !item.read ? (
                                <View
                                    accessibilityElementsHidden
                                    importantForAccessibility="no"
                                    style={{
                                        width: 10,
                                        height: 10,
                                        borderRadius: 5,
                                        backgroundColor: colors.primary,
                                    }}
                                />
                            ) : null
                        }
                        onPress={() => onPress(item)}
                        onLongPress={onLongPress}
                        accessibilityLabel={label}
                        accessibilityActions={leading.map((a) => ({
                            name: a.key,
                            label: a.label,
                        }))}
                        onAccessibilityAction={(e) =>
                            leading
                                .find((a) => a.key === e.nativeEvent.actionName)
                                ?.onPress()
                        }
                    />
                )}
            </ContextMenu>
        </SwipeCell>
    );
});
