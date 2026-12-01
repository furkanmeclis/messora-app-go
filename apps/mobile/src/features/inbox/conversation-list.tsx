import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import {
    Bot,
    CheckCheck,
    ChevronDown,
    FileText,
    Hand,
    Image as ImageIcon,
    LayoutTemplate,
    Lock,
    LockOpen,
    MapPin,
    Mic,
    Sticker,
    UserCheck,
    UserRound,
    Video,
    type LucideIcon,
} from 'lucide-react-native';
import { memo, useMemo, useState } from 'react';
import {
    Platform,
    Pressable,
    RefreshControl,
    ScrollView,
    Text,
    View,
} from 'react-native';

import type { Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { useCan, useMe, useTags } from '@/api/use-api';
import { useHaptics } from '@/design/haptics';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { useRealtimeState } from '@/realtime/realtime';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    ActionMenu,
    Avatar,
    Cell,
    CellSeparator,
    ContextMenu,
    CountBadge,
    StateView,
    SwipeCell,
    MAX_FONT_SCALE,
    systemType,
    useToast,
    type MenuItem,
    type SwipeAction,
} from '@/ui/kit';
import { initials } from '@/ui/avatar';

import {
    matchesFilters,
    useConversationAction,
    useConversations,
    useTagContacts,
} from './api';
import { chatPalette } from './chat/palette';
import { TickIcon } from './chat/ticks';
import { timeLabel } from './format';
import {
    chipFilters,
    chipsFor,
    rowPreview,
    type InboxChip,
    type PreviewIcon,
} from './list-logic';

type Conversation = Schemas['Conversation'];
type Status = 'open' | 'closed' | 'all';

const PREVIEW_ICONS: Record<NonNullable<PreviewIcon>, LucideIcon> = {
    image: ImageIcon,
    video: Video,
    audio: Mic,
    document: FileText,
    template: LayoutTemplate,
    location: MapPin,
    contacts: UserRound,
    sticker: Sticker,
};

/** The avatar with who handles the conversation: the AI or a teammate. */
function RowAvatar({ c, name }: { c: Conversation; name: string }) {
    const { colors } = useTheme();
    const ring = {
        position: 'absolute' as const,
        right: -3,
        bottom: -3,
        borderWidth: 2,
        borderColor: colors.background,
        borderRadius: 11,
        width: 22,
        height: 22,
        alignItems: 'center' as const,
        justifyContent: 'center' as const,
    };
    return (
        <View>
            <Avatar name={name} size={52} />
            {c.owner_type === 'ai' ? (
                <View style={[ring, { backgroundColor: colors.ai }]}>
                    <Bot color={colors.onAi} size={12} />
                </View>
            ) : c.assignee ? (
                <View style={[ring, { backgroundColor: colors.primary }]}>
                    <Text
                        maxFontSizeMultiplier={1}
                        style={{
                            color: colors.onPrimary,
                            fontSize: 8,
                            fontWeight: '700',
                        }}
                    >
                        {initials(c.assignee.name)}
                    </Text>
                </View>
            ) : null}
        </View>
    );
}

const Row = memo(function Row({
    c,
    selected,
    onPress,
    onInfo,
    me,
    canAssign,
    now,
}: {
    c: Conversation;
    selected: boolean;
    onPress: (c: Conversation) => void;
    onInfo?: (c: Conversation) => void;
    me?: string;
    canAssign: boolean;
    now: number;
}) {
    const { t, intl } = useI18n();
    const { colors, scheme } = useTheme();
    const haptics = useHaptics();
    const toast = useToast();
    const action = useConversationAction(c.id);
    const name = c.contact.name || c.contact.profile_name || c.contact.phone;
    const unread = c.unread_count > 0;
    const preview = rowPreview(t, c.last_message);
    const palette = chatPalette(scheme, colors);
    const PreviewIcon = preview.icon ? PREVIEW_ICONS[preview.icon] : null;
    const run = (a: Parameters<typeof action.mutate>[0]) => {
        haptics.tap();
        action.mutate(a, {
            onError: (err) => toast.show(errorMessage(t, err), 'error'),
        });
    };
    const mine = Boolean(me && c.assignee?.id === me);
    const toggle =
        c.status === 'open'
            ? { label: t('inbox.swipe.close'), kind: 'close' as const }
            : { label: t('inbox.swipe.reopen'), kind: 'reopen' as const };

    const leading: SwipeAction[] = unread
        ? [
              {
                  key: 'read',
                  label: t('inbox.swipe.read'),
                  icon: CheckCheck,
                  color: colors.primary,
                  onPress: () => run({ kind: 'read' }),
              },
          ]
        : [];
    const trailing: SwipeAction[] = [
        ...(canAssign && me && !mine
            ? [
                  {
                      key: 'mine',
                      label: t('inbox.swipe.mine'),
                      icon: UserCheck,
                      color: '#0F766E',
                      onPress: () => run({ kind: 'assign', assigneeId: me }),
                  },
              ]
            : []),
        {
            key: 'toggle',
            label: toggle.label,
            icon: c.status === 'open' ? Lock : LockOpen,
            color: c.status === 'open' ? '#5A5C65' : colors.success,
            onPress: () => run({ kind: toggle.kind }),
        },
    ];
    const menu: MenuItem[] = [
        {
            id: 'read',
            title: t('inbox.swipe.read'),
            icon: 'checkmark.message',
            hidden: !unread,
        },
        {
            id: 'mine',
            title: t('inbox.swipe.mine'),
            icon: 'person.crop.circle.badge.checkmark',
            hidden: !(canAssign && me && !mine),
        },
        {
            id: 'info',
            title: t('inbox.info.title'),
            icon: 'info.circle',
            hidden: !onInfo,
        },
        {
            id: 'toggle',
            title: toggle.label,
            icon: c.status === 'open' ? 'lock' : 'lock.open',
            destructive: c.status === 'open',
        },
    ];
    const onMenu = (id: string) => {
        if (id === 'read') run({ kind: 'read' });
        else if (id === 'mine' && me) run({ kind: 'assign', assigneeId: me });
        else if (id === 'info') onInfo?.(c);
        else if (id === 'toggle') run({ kind: toggle.kind });
    };

    const a11y = [
        name,
        preview.text,
        unread ? t('inbox.list.unread', { count: c.unread_count }) : '',
        c.owner_type === 'ai' ? t('inbox.list.ai') : '',
        c.assignee ? t('inbox.list.assignedTo', { name: c.assignee.name }) : '',
        c.pending_handoff_id ? t('inbox.list.waitingHuman') : '',
        c.status === 'closed' ? t('inbox.list.closed') : '',
        timeLabel(t, c.last_message_at, now, intl),
    ]
        .filter(Boolean)
        .join(', ');

    const subtitle = (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            {preview.ticks ? (
                <TickIcon
                    kind={preview.ticks}
                    color={colors.textMuted}
                    readColor={palette.read}
                    failedColor={colors.danger}
                    size={16}
                />
            ) : null}
            {PreviewIcon ? (
                <PreviewIcon color={colors.textMuted} size={15} />
            ) : null}
            <Text
                numberOfLines={Platform.OS === 'ios' ? 2 : 1}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.subhead,
                    {
                        color: unread ? colors.text : colors.textMuted,
                        flex: 1,
                    },
                ]}
            >
                {preview.text}
            </Text>
        </View>
    );
    const accessories = (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {c.pending_handoff_id ? (
                <Hand color={colors.warning} size={16} />
            ) : null}
            {c.status === 'closed' ? (
                <Lock color={colors.textMuted} size={14} />
            ) : null}
            <CountBadge count={c.unread_count} />
        </View>
    );

    return (
        <SwipeCell leading={leading} trailing={trailing}>
            <ContextMenu items={menu} onSelect={onMenu} title={name}>
                {({ onLongPress }) => (
                    <Cell
                        testID="conversation-row"
                        leading={<RowAvatar c={c} name={name} />}
                        title={name}
                        strong={unread}
                        meta={timeLabel(t, c.last_message_at, now, intl)}
                        metaAccent={unread}
                        subtitle={subtitle}
                        accessories={accessories}
                        selected={selected}
                        onPress={() => onPress(c)}
                        onLongPress={onLongPress}
                        accessibilityLabel={a11y}
                        accessibilityActions={[
                            ...leading.map((x) => ({
                                name: x.key,
                                label: x.label,
                            })),
                            ...trailing.map((x) => ({
                                name: x.key,
                                label: x.label,
                            })),
                        ]}
                        onAccessibilityAction={(e) =>
                            [...leading, ...trailing]
                                .find((x) => x.key === e.nativeEvent.actionName)
                                ?.onPress()
                        }
                    />
                )}
            </ContextMenu>
        </SwipeCell>
    );
});

/** A pill of the filter row (WhatsApp's chips, in the brand's colours). */
function Chip({
    label,
    selected,
    onPress,
    testID,
    trailing,
}: {
    label: string;
    selected?: boolean;
    onPress?: () => void;
    testID?: string;
    trailing?: React.ReactNode;
}) {
    const { colors } = useTheme();
    const body = (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                height: 32,
                paddingHorizontal: 14,
                borderRadius: 16,
                backgroundColor: selected
                    ? colors.primarySoft
                    : colors.surfaceSunken,
            }}
        >
            <Text
                maxFontSizeMultiplier={1.4}
                style={[
                    systemType.subhead,
                    {
                        color: selected
                            ? colors.onPrimarySoft
                            : colors.textMuted,
                        fontWeight: selected ? '600' : '500',
                    },
                ]}
            >
                {label}
            </Text>
            {trailing}
        </View>
    );
    if (!onPress) return body;
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            accessibilityState={{ selected }}
            onPress={onPress}
            hitSlop={{ top: 6, bottom: 6 }}
        >
            {body}
        </Pressable>
    );
}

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
            style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: color,
                alignSelf: 'center',
                marginHorizontal: 6,
            }}
        />
    );
}

/**
 * The conversation list, WhatsApp-style: chips (all, unread, mine,
 * unassigned), a label and a status menu, rows with the last message's
 * ticks and kind, unread badges and who handles it, swipe actions and a
 * long-press menu, pull to refresh, cursor pages and live updates. The
 * search text comes from the screen's native search bar.
 */
export function ConversationList({
    selectedId,
    onSelect,
    onInfo,
    query = '',
}: {
    selectedId?: string;
    onSelect: (c: Conversation) => void;
    onInfo?: (c: Conversation) => void;
    query?: string;
}) {
    const { t } = useI18n();
    const { colors, spacing } = useTheme();
    const can = useCan();
    const me = useMe();
    const tags = useTags();
    const readAll = can('conversations.read_all');
    const chips = chipsFor(readAll);
    // Until the person picks one, the first chip for their role (which
    // changes once /me loads).
    const [picked, setChip] = useState<InboxChip | null>(null);
    const chip = picked && chips.includes(picked) ? picked : chips[0]!;
    const [status, setStatus] = useState<Status>('open');
    const [tagId, setTagId] = useState<string | undefined>();
    const f = chipFilters(chip, { readAll, status, tagId, q: query });
    const list = useConversations({ ...f, tagId: undefined });
    const tagContacts = useTagContacts(tagId);
    const [now] = useState(() => Date.now());
    const myId = me.data?.user.id;
    const filterKey = JSON.stringify(f);
    const items = useMemo(() => {
        const seen = new Set<string>();
        const set = tagContacts.data ? new Set(tagContacts.data) : undefined;
        const out: Conversation[] = [];
        for (const p of list.data?.pages ?? [])
            for (const c of p.data) {
                if (seen.has(c.id)) continue;
                seen.add(c.id);
                if (tagId && set && !set.has(c.contact.id)) continue;
                // Local updates (assign, close) may move a row out.
                if (!matchesFilters(c, f, myId)) continue;
                out.push(c);
            }
        return out;
        // `f` is rebuilt every render; filterKey stands for it.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [list.data, tagContacts.data, filterKey, tagId, myId]);

    const tagName = tags.data?.find((x) => x.id === tagId)?.name;
    const statusLabel = (s: Status) =>
        s === 'all'
            ? t('inbox.filters.anyStatus')
            : t(`inbox.filters.${s}` as MessageKey);
    const header = (
        <View style={{ paddingBottom: spacing.sm }}>
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{
                    gap: spacing.sm,
                    paddingHorizontal: spacing.lg,
                    paddingVertical: spacing.xs,
                }}
                accessibilityLabel={t('inbox.chips.filters')}
            >
                {chips.map((c) => (
                    <Chip
                        key={c}
                        testID={`inbox-chip-${c}`}
                        label={t(`inbox.chips.${c}`)}
                        selected={chip === c}
                        onPress={() => setChip(c)}
                    />
                ))}
                <ActionMenu
                    label={t('inbox.chips.labels')}
                    title={t('inbox.chips.labels')}
                    testID="inbox-labels"
                    items={
                        tags.data?.length
                            ? [
                                  {
                                      id: '-',
                                      title: t('inbox.chips.all'),
                                      checked: !tagId,
                                  },
                                  ...tags.data.slice(0, 40).map((tag) => ({
                                      id: tag.id,
                                      title: tag.name,
                                      checked: tagId === tag.id,
                                  })),
                              ]
                            : [
                                  {
                                      id: '-',
                                      title: t('inbox.chips.noLabels'),
                                      disabled: true,
                                  },
                              ]
                    }
                    onSelect={(id) => setTagId(id === '-' ? undefined : id)}
                >
                    <Chip
                        label={tagName ?? t('inbox.chips.labels')}
                        selected={Boolean(tagId)}
                        trailing={
                            <ChevronDown
                                color={
                                    tagId
                                        ? colors.onPrimarySoft
                                        : colors.textMuted
                                }
                                size={14}
                            />
                        }
                    />
                </ActionMenu>
                <ActionMenu
                    label={t('inbox.chips.status')}
                    title={t('inbox.chips.status')}
                    testID="inbox-status"
                    items={(['open', 'closed', 'all'] as const).map((s) => ({
                        id: s,
                        title: statusLabel(s),
                        checked: status === s,
                    }))}
                    onSelect={(id) => setStatus(id as Status)}
                >
                    <Chip
                        label={statusLabel(status)}
                        selected={status !== 'open'}
                        trailing={
                            <ChevronDown
                                color={
                                    status !== 'open'
                                        ? colors.onPrimarySoft
                                        : colors.textMuted
                                }
                                size={14}
                            />
                        }
                    />
                </ActionMenu>
                <LiveDot />
            </ScrollView>
            <OfflineBanner />
        </View>
    );

    const renderItem: ListRenderItem<Conversation> = ({ item }) => (
        <Row
            c={item}
            selected={item.id === selectedId}
            onPress={onSelect}
            onInfo={onInfo}
            me={myId}
            canAssign={can('conversations.assign')}
            now={now}
        />
    );

    const filtered = chip !== chips[0] || status !== 'open' || tagId || query;
    return (
        <FlashList
            testID="inbox-list"
            data={items}
            keyExtractor={(c) => c.id}
            renderItem={renderItem}
            extraData={selectedId}
            ListHeaderComponent={header}
            ItemSeparatorComponent={CellSeparator}
            contentInsetAdjustmentBehavior="automatic"
            ListEmptyComponent={
                list.isError && !list.data ? (
                    <StateView
                        kind="error"
                        body={errorMessage(t, list.error)}
                        onRetry={() => void list.refetch()}
                    />
                ) : list.isPending ? (
                    <StateView kind="loading" />
                ) : (
                    <StateView
                        kind="empty"
                        title={t('inbox.list.empty')}
                        body={
                            filtered
                                ? t('inbox.list.emptyFiltered')
                                : t('inbox.list.emptyBody')
                        }
                    />
                )
            }
            ListFooterComponent={
                list.isFetchingNextPage ? (
                    <Text
                        style={[
                            systemType.footnote,
                            {
                                color: colors.textMuted,
                                textAlign: 'center',
                                padding: spacing.lg,
                            },
                        ]}
                    >
                        {t('states.loadMore')}
                    </Text>
                ) : (
                    <View style={{ height: spacing.xxl * 2 }} />
                )
            }
            onEndReachedThreshold={0.5}
            onEndReached={() => {
                if (list.hasNextPage && !list.isFetchingNextPage)
                    void list.fetchNextPage();
            }}
            refreshControl={
                <RefreshControl
                    refreshing={list.isRefetching && !list.isFetchingNextPage}
                    onRefresh={() => void list.refetch()}
                    tintColor={colors.primary}
                    colors={[colors.primary]}
                />
            }
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
        />
    );
}
