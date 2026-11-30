import { useRouter } from 'expo-router';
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
import { useMemo, useState } from 'react';
import {
    ActivityIndicator,
    RefreshControl,
    SectionList,
    View,
} from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { routeForPath } from '@/navigation/deep-links';
import {
    EmptyState,
    ErrorState,
    IconButton,
    OfflineBanner,
    PressableScale,
    Screen,
    SegmentedControl,
    SkeletonRow,
    Text,
    useToast,
} from '@/ui';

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

function KindIcon({ item, color }: { item: NotificationItem; color: string }) {
    if (item.kind === 'note.mention') return <AtSign color={color} size={18} />;
    const Icon = ICONS[item.category] ?? Bell;
    return <Icon color={color} size={18} />;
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

/**
 * The in-app notification center: newest first by day, unread marked, live
 * through the realtime connection. A tap marks it read and opens the
 * screen it is about (or the web panel when the app has none).
 */
export function NotificationCenter() {
    const { t, intl } = useI18n();
    const router = useRouter();
    const toast = useToast();
    const { ws } = useApi();
    const { colors, spacing } = useTheme();
    const { size } = useLayout();
    const [filter, setFilter] = useState<'all' | 'unread'>('all');
    useNotificationsLive();
    const list = useNotificationList(filter === 'unread');
    const { one, all } = useMarkRead();
    const items = useMemo(
        () => mergePages(list.data?.pages ?? []),
        [list.data],
    );
    const unread = list.data?.pages[0]?.unread_count ?? 0;
    const sections = useMemo(
        () =>
            groupByDay(items, new Date()).map((g) => ({
                key: g.group,
                title: t(`notifications.${g.group satisfies DayGroup}`),
                data: g.items,
            })),
        [items, t],
    );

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

    const wide = size !== 'compact';
    const body = list.isPending ? (
        <View testID="notifications-loading">
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
        </View>
    ) : list.isError && items.length === 0 ? (
        <ErrorState
            body={errorMessage(t, list.error)}
            onRetry={() => void list.refetch()}
        />
    ) : (
        <SectionList
            testID="notifications-list"
            sections={sections}
            keyExtractor={(n) => n.id}
            stickySectionHeadersEnabled={false}
            contentContainerStyle={{
                paddingBottom: spacing.xxl,
                flexGrow: 1,
                width: '100%',
                maxWidth: wide ? 720 : undefined,
                alignSelf: 'center',
            }}
            refreshControl={
                <RefreshControl
                    refreshing={list.isRefetching && !list.isFetchingNextPage}
                    onRefresh={() => void list.refetch()}
                    tintColor={colors.primary}
                />
            }
            ListHeaderComponent={<PushPermissionBanner />}
            ListEmptyComponent={
                <EmptyState
                    icon={Bell}
                    title={t('notifications.emptyTitle')}
                    body={
                        filter === 'unread'
                            ? t('notifications.emptyUnread')
                            : t('notifications.emptyBody')
                    }
                />
            }
            renderSectionHeader={({ section }) => (
                <Text
                    variant="overline"
                    color="textMuted"
                    role="heading"
                    style={{
                        paddingHorizontal: spacing.xl,
                        paddingTop: spacing.lg,
                        paddingBottom: spacing.xs,
                    }}
                >
                    {section.title}
                </Text>
            )}
            renderItem={({ item }) => (
                <NotificationRow
                    item={item}
                    when={formatWhen(item.updated_at, intl)}
                    onPress={() => open(item)}
                />
            )}
            onEndReachedThreshold={0.4}
            onEndReached={() => {
                if (list.hasNextPage && !list.isFetchingNextPage)
                    void list.fetchNextPage();
            }}
            ListFooterComponent={
                list.isFetchingNextPage ? (
                    <ActivityIndicator
                        color={colors.primary}
                        style={{ padding: spacing.lg }}
                        accessibilityLabel={t('states.loadMore')}
                    />
                ) : undefined
            }
        />
    );

    return (
        <Screen
            title={t('notifications.title')}
            subtitle={
                unread > 0
                    ? t('notifications.unreadCount', { count: unread })
                    : undefined
            }
            scroll={false}
            testID="notifications-screen"
            actions={
                <View style={{ flexDirection: 'row' }}>
                    <IconButton
                        testID="notifications-read-all"
                        icon={CheckCheck}
                        label={t('notifications.markAllRead')}
                        disabled={unread === 0 || all.isPending}
                        onPress={markAll}
                    />
                    <IconButton
                        testID="notifications-preferences"
                        icon={Settings2}
                        label={t('notifications.preferences')}
                        onPress={() =>
                            router.push('/notifications/preferences' as never)
                        }
                    />
                </View>
            }
        >
            <OfflineBanner />
            <View
                style={{
                    paddingHorizontal: spacing.lg,
                    paddingBottom: spacing.sm,
                    width: '100%',
                    maxWidth: wide ? 720 : undefined,
                    alignSelf: 'center',
                }}
            >
                <SegmentedControl
                    testID="notifications-filter"
                    label={t('notifications.filter')}
                    value={filter}
                    onChange={setFilter}
                    options={[
                        { value: 'all', label: t('notifications.all') },
                        {
                            value: 'unread',
                            label: t('notifications.unreadOnly'),
                            count: unread,
                        },
                    ]}
                />
            </View>
            {body}
        </Screen>
    );
}

function NotificationRow({
    item,
    when,
    onPress,
}: {
    item: NotificationItem;
    when: string;
    onPress: () => void;
}) {
    const { t } = useI18n();
    const { colors, spacing, radius } = useTheme();
    const web =
        Boolean(item.link) &&
        !isBillingLink(item.link) &&
        !routeForPath(item.link).native;
    const label = [
        item.read ? null : t('notifications.unread'),
        item.title,
        item.body,
        item.count > 1
            ? t('notifications.coalesced', { count: item.count - 1 })
            : null,
        when,
        web ? t('notifications.opensInWeb') : null,
    ]
        .filter(Boolean)
        .join(', ');
    return (
        <PressableScale
            testID={`notification-${item.id}`}
            role="button"
            accessibilityLabel={label}
            pressedScale={0.99}
            onPress={onPress}
            style={{
                flexDirection: 'row',
                gap: spacing.md,
                marginHorizontal: spacing.sm,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.md,
                borderRadius: radius.lg,
                backgroundColor: item.read ? 'transparent' : colors.surface,
                borderWidth: item.read ? 0 : 1,
                borderColor: colors.border,
                marginBottom: spacing.xxs,
            }}
        >
            <View
                style={{
                    width: 40,
                    height: 40,
                    borderRadius: radius.full,
                    backgroundColor: item.read
                        ? colors.surfaceSunken
                        : colors.primarySoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                <KindIcon
                    item={item}
                    color={item.read ? colors.textMuted : colors.onPrimarySoft}
                />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                    }}
                >
                    <Text
                        variant={item.read ? 'body' : 'bodyStrong'}
                        numberOfLines={2}
                        style={{ flex: 1 }}
                    >
                        {item.title}
                    </Text>
                    <Text variant="caption" color="textMuted">
                        {when}
                    </Text>
                </View>
                {item.body ? (
                    <Text variant="caption" color="textMuted" numberOfLines={3}>
                        {item.body}
                    </Text>
                ) : null}
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                    }}
                >
                    {item.count > 1 ? (
                        <Text variant="caption" color="primary">
                            {t('notifications.coalesced', {
                                count: item.count - 1,
                            })}
                        </Text>
                    ) : null}
                    {web ? (
                        <ExternalLink color={colors.textMuted} size={12} />
                    ) : null}
                </View>
            </View>
            {!item.read ? (
                <View
                    accessibilityElementsHidden
                    importantForAccessibility="no"
                    style={{
                        width: 8,
                        height: 8,
                        borderRadius: 4,
                        marginTop: 6,
                        backgroundColor: colors.primary,
                    }}
                />
            ) : null}
        </PressableScale>
    );
}
