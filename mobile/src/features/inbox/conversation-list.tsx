import {
    Bot,
    CheckCheck,
    Lock,
    Search,
    UserCheck,
    X,
} from 'lucide-react-native';
import { memo, useMemo, useRef, useState } from 'react';
import {
    FlatList,
    RefreshControl,
    TextInput,
    View,
    type ListRenderItem,
} from 'react-native';
import ReanimatedSwipeable, {
    type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';

import type { Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import type { ConversationFilters } from '@/api/keys';
import { useCan, useMe, useTags } from '@/api/use-api';
import { useHaptics } from '@/design/haptics';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { useRealtimeState } from '@/realtime/realtime';
import {
    Avatar,
    Badge,
    Chip,
    ChipRow,
    EmptyState,
    ErrorState,
    OfflineBanner,
    PressableScale,
    SegmentedControl,
    SkeletonRow,
    Text,
    useToast,
} from '@/ui';

import {
    matchesFilters,
    useConversationAction,
    useConversations,
    useTagContacts,
} from './api';
import { previewText, timeLabel, windowState } from './format';

type Conversation = Schemas['Conversation'];

function LiveDot() {
    const state = useRealtimeState();
    const { t } = useI18n();
    const { colors } = useTheme();
    const color =
        state === 'connected'
            ? colors.success
            : state === 'connecting'
              ? colors.warning
              : colors.textMuted;
    const label =
        state === 'connected'
            ? t('inbox.list.live')
            : state === 'connecting'
              ? t('inbox.list.connecting')
              : t('inbox.list.offline');
    return (
        <View
            accessible
            accessibilityLabel={label}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
        >
            <View
                style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: color,
                }}
            />
            <Text variant="caption" color="textMuted">
                {label}
            </Text>
        </View>
    );
}

function SwipeAction({
    label,
    icon: Icon,
    color,
    onPress,
}: {
    label: string;
    icon: typeof CheckCheck;
    color: string;
    onPress: () => void;
}) {
    return (
        <PressableScale
            role="button"
            accessibilityLabel={label}
            onPress={onPress}
            style={{
                width: 92,
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                backgroundColor: color,
            }}
        >
            <Icon color="#FFFFFF" size={20} />
            <Text
                variant="caption"
                style={{ color: '#FFFFFF', fontFamily: 'Inter_600SemiBold' }}
                numberOfLines={1}
            >
                {label}
            </Text>
        </PressableScale>
    );
}

const Row = memo(function Row({
    c,
    selected,
    onPress,
    me,
    canAssign,
    now,
}: {
    c: Conversation;
    selected: boolean;
    onPress: (c: Conversation) => void;
    me?: string;
    canAssign: boolean;
    now: number;
}) {
    const { t, intl } = useI18n();
    const { colors, spacing, radius } = useTheme();
    const haptics = useHaptics();
    const toast = useToast();
    const action = useConversationAction(c.id);
    const swipe = useRef<SwipeableMethods>(null);
    const name = c.contact.name || c.contact.profile_name || c.contact.phone;
    const unread = c.unread_count > 0;
    const win = windowState(c, now);
    const outbound = c.last_message?.direction === 'outbound';
    const run = (a: Parameters<typeof action.mutate>[0]) => {
        swipe.current?.close();
        haptics.tap();
        action.mutate(a, {
            onError: (err) => toast.show(errorMessage(t, err), 'error'),
        });
    };
    const left = () => (
        <View style={{ flexDirection: 'row' }}>
            {unread ? (
                <SwipeAction
                    label={t('inbox.swipe.read')}
                    icon={CheckCheck}
                    color={colors.primary}
                    onPress={() => run({ kind: 'read' })}
                />
            ) : null}
            {canAssign && me && c.assignee?.id !== me ? (
                <SwipeAction
                    label={t('inbox.swipe.mine')}
                    icon={UserCheck}
                    color="#0F766E"
                    onPress={() => run({ kind: 'assign', assigneeId: me })}
                />
            ) : null}
        </View>
    );
    const right = () => (
        <SwipeAction
            label={
                c.status === 'open'
                    ? t('inbox.swipe.close')
                    : t('inbox.swipe.reopen')
            }
            icon={c.status === 'open' ? Lock : CheckCheck}
            color={c.status === 'open' ? '#5A5C65' : colors.success}
            onPress={() =>
                run({ kind: c.status === 'open' ? 'close' : 'reopen' })
            }
        />
    );
    const a11y = [
        name,
        previewText(t, c.last_message),
        unread ? t('inbox.list.unread', { count: c.unread_count }) : '',
        c.assignee ? t('inbox.list.assignedTo', { name: c.assignee.name }) : '',
        c.status === 'closed' ? t('inbox.list.closed') : '',
    ]
        .filter(Boolean)
        .join(', ');
    return (
        <ReanimatedSwipeable
            ref={swipe}
            friction={2}
            leftThreshold={60}
            rightThreshold={60}
            overshootLeft={false}
            overshootRight={false}
            renderLeftActions={left}
            renderRightActions={right}
        >
            <PressableScale
                testID="conversation-row"
                role="button"
                accessibilityLabel={a11y}
                accessibilityState={{ selected }}
                accessibilityActions={[
                    ...(unread
                        ? [{ name: 'read', label: t('inbox.swipe.read') }]
                        : []),
                    {
                        name: 'toggle',
                        label:
                            c.status === 'open'
                                ? t('inbox.swipe.close')
                                : t('inbox.swipe.reopen'),
                    },
                ]}
                onAccessibilityAction={(e) => {
                    if (e.nativeEvent.actionName === 'read')
                        run({ kind: 'read' });
                    if (e.nativeEvent.actionName === 'toggle')
                        run({ kind: c.status === 'open' ? 'close' : 'reopen' });
                }}
                pressedScale={0.99}
                onPress={() => onPress(c)}
                style={{
                    flexDirection: 'row',
                    gap: spacing.md,
                    paddingHorizontal: spacing.lg,
                    paddingVertical: spacing.md,
                    backgroundColor: selected
                        ? colors.primarySoft
                        : colors.background,
                    borderRadius: selected ? radius.lg : 0,
                }}
            >
                <View>
                    <Avatar name={name} size={48} />
                    {c.owner_type === 'ai' ? (
                        <View
                            style={{
                                position: 'absolute',
                                right: -2,
                                bottom: -2,
                                backgroundColor: colors.ai,
                                borderRadius: 10,
                                padding: 3,
                                borderWidth: 2,
                                borderColor: colors.background,
                            }}
                        >
                            <Bot color={colors.onAi} size={11} />
                        </View>
                    ) : null}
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
                            variant={unread ? 'bodyStrong' : 'body'}
                            numberOfLines={1}
                            style={{ flex: 1 }}
                        >
                            {name}
                        </Text>
                        <Text
                            variant="caption"
                            color={unread ? 'primary' : 'textMuted'}
                        >
                            {timeLabel(t, c.last_message_at, now, intl)}
                        </Text>
                    </View>
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.sm,
                        }}
                    >
                        <Text
                            variant="label"
                            color={unread ? 'text' : 'textMuted'}
                            numberOfLines={1}
                            style={{ flex: 1 }}
                        >
                            {outbound ? t('inbox.list.you') : ''}
                            {previewText(t, c.last_message)}
                        </Text>
                        {unread ? (
                            <Badge tone="primary" count={c.unread_count} />
                        ) : null}
                    </View>
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.sm,
                            marginTop: 2,
                        }}
                    >
                        <View
                            accessibilityLabel={
                                win.open
                                    ? t('inbox.list.windowOpen')
                                    : t('inbox.list.windowClosed')
                            }
                            style={{
                                width: 6,
                                height: 6,
                                borderRadius: 3,
                                backgroundColor: win.open
                                    ? colors.success
                                    : colors.borderStrong,
                            }}
                        />
                        <Text
                            variant="caption"
                            color="textMuted"
                            numberOfLines={1}
                        >
                            {[
                                c.assignee?.name,
                                c.pending_handoff_id
                                    ? t('inbox.list.waitingHuman')
                                    : '',
                                c.status === 'closed'
                                    ? t('inbox.list.closed')
                                    : '',
                                c.phone_number.verified_name,
                            ]
                                .filter(Boolean)
                                .join(' · ')}
                        </Text>
                    </View>
                </View>
            </PressableScale>
        </ReanimatedSwipeable>
    );
});

/**
 * The conversation list with its filters: whose (mine, unassigned, all
 * with read_all), status, unread and labels (contact tags), plus a search.
 */
export function ConversationList({
    selectedId,
    onSelect,
    header,
}: {
    selectedId?: string;
    onSelect: (c: Conversation) => void;
    header?: React.ReactNode;
}) {
    const { t } = useI18n();
    const { colors, spacing, radius, typography } = useTheme();
    const can = useCan();
    const me = useMe();
    const tags = useTags();
    const readAll = can('conversations.read_all');
    const [filters, setFilters] = useState<ConversationFilters>({
        assignee: 'all',
        status: 'open',
    });
    const [q, setQ] = useState('');
    const [debounced, setDebounced] = useState('');
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const assignee =
        !readAll && filters.assignee === 'all'
            ? 'me'
            : (filters.assignee ?? 'all');
    const f: ConversationFilters = { ...filters, assignee, q: debounced };
    const list = useConversations({ ...f, tagId: undefined });
    const tagContacts = useTagContacts(filters.tagId);
    const [now] = useState(() => Date.now());
    const myId = me.data?.user.id;
    const items = useMemo(() => {
        const seen = new Set<string>();
        const set = tagContacts.data ? new Set(tagContacts.data) : undefined;
        const out: Conversation[] = [];
        for (const p of list.data?.pages ?? [])
            for (const c of p.data) {
                if (seen.has(c.id)) continue;
                seen.add(c.id);
                if (filters.tagId && set && !set.has(c.contact.id)) continue;
                // Local updates (assign, close) may move a row out.
                if (!matchesFilters(c, f, myId)) continue;
                out.push(c);
            }
        return out;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [list.data, tagContacts.data, filters, assignee, debounced, myId]);

    const set = (patch: Partial<ConversationFilters>) =>
        setFilters((prev) => ({ ...prev, ...patch }));
    const onSearch = (text: string) => {
        setQ(text);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setDebounced(text), 300);
    };
    // "All" needs conversations.read_all; agents see theirs and the pool.
    const assigneeOptions = [
        ...(readAll
            ? [{ value: 'all' as const, label: t('inbox.filters.all') }]
            : []),
        { value: 'me' as const, label: t('inbox.filters.mine') },
        { value: 'unassigned' as const, label: t('inbox.filters.unassigned') },
    ];

    const renderItem: ListRenderItem<Conversation> = ({ item }) => (
        <Row
            c={item}
            selected={item.id === selectedId}
            onPress={onSelect}
            me={myId}
            canAssign={can('conversations.assign')}
            now={now}
        />
    );

    const filtersActive =
        filters.status !== 'open' ||
        filters.unread ||
        filters.tagId ||
        assignee !== (readAll ? 'all' : 'me') ||
        debounced;

    const top = (
        <View style={{ gap: spacing.sm, paddingBottom: spacing.sm }}>
            {header}
            <View style={{ paddingHorizontal: spacing.lg }}>
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                        minHeight: 44,
                        paddingHorizontal: spacing.md,
                        borderRadius: radius.lg,
                        backgroundColor: colors.surfaceSunken,
                    }}
                >
                    <Search color={colors.textMuted} size={18} />
                    <TextInput
                        testID="inbox-search"
                        value={q}
                        onChangeText={onSearch}
                        placeholder={t('inbox.filters.searchPlaceholder')}
                        placeholderTextColor={colors.textMuted}
                        accessibilityLabel={t(
                            'inbox.filters.searchPlaceholder',
                        )}
                        returnKeyType="search"
                        autoCorrect={false}
                        style={[
                            {
                                flex: 1,
                                color: colors.text,
                                fontFamily: typography.body.fontFamily,
                                fontSize: typography.body.fontSize,
                                paddingVertical: 8,
                            },
                        ]}
                    />
                    {q ? (
                        <PressableScale
                            role="button"
                            accessibilityLabel={t('common.clear')}
                            hitSlop={10}
                            onPress={() => onSearch('')}
                        >
                            <X color={colors.textMuted} size={16} />
                        </PressableScale>
                    ) : null}
                </View>
            </View>
            <View style={{ paddingHorizontal: spacing.lg }}>
                <SegmentedControl
                    testID="inbox-assignee"
                    label={t('inbox.filters.label')}
                    value={assignee}
                    options={assigneeOptions}
                    onChange={(v) => set({ assignee: v })}
                />
            </View>
            <ChipRow>
                {(['open', 'closed', 'all'] as const).map((s) => (
                    <Chip
                        key={s}
                        testID={`inbox-status-${s}`}
                        label={
                            s === 'all'
                                ? t('inbox.filters.anyStatus')
                                : t(`inbox.filters.${s}`)
                        }
                        selected={filters.status === s}
                        onPress={() => set({ status: s })}
                    />
                ))}
                <Chip
                    testID="inbox-unread"
                    label={t('inbox.filters.unread')}
                    selected={Boolean(filters.unread)}
                    onPress={() => set({ unread: !filters.unread })}
                />
                {(tags.data ?? []).slice(0, 12).map((tag) => (
                    <Chip
                        key={tag.id}
                        label={tag.name}
                        color={tag.color}
                        selected={filters.tagId === tag.id}
                        onPress={() =>
                            set({
                                tagId:
                                    filters.tagId === tag.id
                                        ? undefined
                                        : tag.id,
                            })
                        }
                    />
                ))}
            </ChipRow>
            <View
                style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingHorizontal: spacing.lg,
                }}
            >
                <LiveDot />
                {filtersActive ? (
                    <PressableScale
                        role="button"
                        accessibilityLabel={t('inbox.filters.clear')}
                        hitSlop={8}
                        onPress={() => {
                            setFilters({ assignee: 'all', status: 'open' });
                            onSearch('');
                        }}
                    >
                        <Text variant="caption" color="primary">
                            {t('inbox.filters.clear')}
                        </Text>
                    </PressableScale>
                ) : null}
            </View>
        </View>
    );

    if (list.isError && !list.data)
        return (
            <View style={{ flex: 1 }}>
                {top}
                <ErrorState
                    body={errorMessage(t, list.error)}
                    onRetry={() => void list.refetch()}
                />
            </View>
        );

    return (
        <View style={{ flex: 1 }}>
            <OfflineBanner />
            <FlatList
                testID="inbox-list"
                data={items}
                keyExtractor={(c) => c.id}
                renderItem={renderItem}
                ListHeaderComponent={top}
                ItemSeparatorComponent={() => (
                    <View
                        style={{
                            height: 1,
                            marginLeft: 76,
                            backgroundColor: colors.border,
                        }}
                    />
                )}
                ListEmptyComponent={
                    list.isPending ? (
                        <View>
                            <SkeletonRow />
                            <SkeletonRow />
                            <SkeletonRow />
                            <SkeletonRow />
                        </View>
                    ) : (
                        <EmptyState
                            title={t('inbox.list.empty')}
                            body={
                                filtersActive
                                    ? t('inbox.list.emptyFiltered')
                                    : t('inbox.list.emptyBody')
                            }
                        />
                    )
                }
                ListFooterComponent={
                    list.isFetchingNextPage ? (
                        <Text
                            variant="caption"
                            color="textMuted"
                            align="center"
                            style={{ padding: spacing.lg }}
                        >
                            {t('states.loadMore')}
                        </Text>
                    ) : undefined
                }
                onEndReachedThreshold={0.4}
                onEndReached={() => {
                    if (list.hasNextPage && !list.isFetchingNextPage)
                        void list.fetchNextPage();
                }}
                refreshControl={
                    <RefreshControl
                        refreshing={
                            list.isRefetching && !list.isFetchingNextPage
                        }
                        onRefresh={() => void list.refetch()}
                        tintColor={colors.primary}
                        colors={[colors.primary]}
                    />
                }
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                contentContainerStyle={{
                    paddingBottom: spacing.xxl,
                    flexGrow: 1,
                }}
            />
        </View>
    );
}
