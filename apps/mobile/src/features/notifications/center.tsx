import { beforeUppercase } from '@/i18n/text';
import { Stack, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import {
    AtSign,
    Bell,
    CheckCheck,
    ExternalLink,
    Inbox,
    LifeBuoy,
    Megaphone,
    Settings2,
    ShieldAlert,
    Users,
    Workflow,
    type LucideIcon,
} from 'lucide-react-native';
import { memo, useMemo, useState } from 'react';
import { Platform, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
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
    SwipeCell,
    systemType,
    useToast,
    type MenuItem,
    type SwipeAction,
} from '@/ui/kit';

import { useMarkRead, useNotificationList, useNotificationsLive } from './api';
import {
    groupByDay,
    isBillingLink,
    mergePages,
    type DayGroup,
    type NotificationItem,
} from './model';
import { PushPermissionBanner } from './push-banner';

const ICONS: Record<string, LucideIcon> = {
    inbox: Inbox,
    campaigns: Megaphone,
    automations: Workflow,
    contacts: Users,
    support: LifeBuoy,
    security: ShieldAlert,
};

const ICON_SIZE = 40;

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
 * the app has none); swipe or long press to mark it read.
 */
export function NotificationCenter() {
    const { t, intl } = useI18n();
    const router = useRouter();
    const toast = useToast();
    const { ws } = useApi();
    const { colors, spacing } = useTheme();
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
        if (route.native) router.push(route.href as never);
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
                {unread > 0 ? (
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted },
                        ]}
                    >
                        {t('notifications.unreadCount', { count: unread })}
                    </Text>
                ) : null}
            </View>
        </View>
    );

    return (
        <View testID="notifications-screen" style={{ flex: 1 }}>
            <Stack.Screen
                options={{
                    title: t('notifications.title'),
                    headerLargeTitle: Platform.OS === 'ios',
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
    const label = [
        item.read ? null : t('notifications.unread'),
        item.title,
        item.body,
        coalesced,
        when,
        web ? t('notifications.opensInWeb') : null,
    ]
        .filter(Boolean)
        .join(', ');
    const Icon =
        item.kind === 'note.mention' ? AtSign : (ICONS[item.category] ?? Bell);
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
            {item.body ? (
                <Text
                    numberOfLines={3}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.subhead, { color: colors.textMuted }]}
                >
                    {item.body}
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
                        <ExternalLink color={colors.textMuted} size={12} />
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
                            <View
                                style={{
                                    width: ICON_SIZE,
                                    height: ICON_SIZE,
                                    borderRadius: ICON_SIZE / 2,
                                    backgroundColor: item.read
                                        ? colors.surfaceSunken
                                        : colors.primarySoft,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                }}
                            >
                                <Icon
                                    color={
                                        item.read
                                            ? colors.textMuted
                                            : colors.onPrimarySoft
                                    }
                                    size={18}
                                />
                            </View>
                        }
                        title={item.title}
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
