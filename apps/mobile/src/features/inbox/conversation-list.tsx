import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import {
    CheckCheck,
    ChevronDown,
    CircleDot,
    Clock,
    FileText,
    Hand,
    Image as ImageIcon,
    Inbox,
    LayoutTemplate,
    Ellipsis,
    Lock,
    LockOpen,
    MapPin,
    MessageSquareDot,
    Mic,
    Sticker,
    Tag,
    Timer,
    UserCheck,
    UserRound,
    UserRoundCheck,
    UserRoundX,
    Video,
    type LucideIcon,
} from 'lucide-react-native';
import { memo, useCallback, useMemo, useState, type ReactNode } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';

import type { Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { useApi, useCan, useMe, useTags } from '@/api/use-api';
import { HUES, softColors, type Hue } from '@/design/color';
import { useHaptics } from '@/design/haptics';
import { useTheme } from '@/design/theme';
import { OraLive } from '@/features/assistant/ora-icon';
import { contactLabel } from '@/features/contacts/label';
import { useDepartmentsMode } from '@/features/departments/api';
import { DepartmentPicker } from '@/features/departments/department-picker';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { queueMessage } from '@/outbox/runner';
import { useRealtimeState } from '@/realtime/realtime';
import { OfflineBanner } from '@/ui/error-boundary';
import { DisconnectedBanner } from './disconnected-banner';
import {
    ActionMenu,
    Avatar,
    Cell,
    CellSeparator,
    FilterChip,
    ContextMenu,
    CountBadge,
    StateView,
    SwipeCell,
    MAX_FONT_SCALE,
    Pill,
    systemType,
    useToast,
    useBrandRefresh,
    type MenuItem,
    type SwipeAction,
} from '@/ui/kit';
import { initials } from '@/ui/avatar';

import {
    matchesFilters,
    useConversationAction,
    useConversations,
    useTabCounts,
    useTagContacts,
    useWaitingHumanCount,
} from './api';
import { ActionsSheet, type ActionsView } from './actions-sheet';
import { shownCount, type TabCounts } from './counts';
import { chatPalette } from './chat/palette';
import { TickIcon } from './chat/ticks';
import { formatDuration, timeLabel, windowState } from './format';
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

const PREVIEW_HUES: Record<NonNullable<PreviewIcon>, Hue> = {
    image: 'blue',
    video: 'violet',
    audio: 'teal',
    document: 'orange',
    template: 'indigo',
    location: 'pink',
    contacts: 'teal',
    sticker: 'orange',
};

const CHIP_LOOK: Record<InboxChip, { icon: LucideIcon; hue: Hue }> = {
    all: { icon: Inbox, hue: 'indigo' },
    unread: { icon: MessageSquareDot, hue: 'blue' },
    waitingHuman: { icon: Hand, hue: 'orange' },
    mine: { icon: UserRoundCheck, hue: 'teal' },
    unassigned: { icon: UserRoundX, hue: 'pink' },
    closing: { icon: Timer, hue: 'violet' },
};

/** The avatar with who handles the conversation: Ora or a teammate. */
function RowAvatar({ c, name }: { c: Conversation; name: string }) {
    const { colors, scheme } = useTheme();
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
                <View
                    style={[
                        ring,
                        {
                            backgroundColor:
                                scheme === 'dark' ? '#22232B' : '#FFFFFF',
                        },
                    ]}
                >
                    <OraLive state="idle" size={16} />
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

/** How long the customer can still be written to; wraps in large text. */
function TimeLeft({ text }: { text: string }) {
    const { colors } = useTheme();
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                alignSelf: 'flex-start',
                gap: 4,
                minHeight: 24,
                paddingHorizontal: 9,
                paddingVertical: 3,
                borderRadius: 12,
                backgroundColor: colors.warningSoft,
            }}
        >
            <Clock color={colors.onWarningSoft} size={13} />
            <Text
                testID="window-left"
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.caption,
                    {
                        color: colors.onWarningSoft,
                        fontWeight: '600',
                        flexShrink: 1,
                    },
                ]}
            >
                {text}
            </Text>
        </View>
    );
}

const Row = memo(function Row({
    c,
    selected,
    onPress,
    onInfo,
    onActions,
    me,
    can,
    now,
    departments = false,
}: {
    /** Departments mode: the department badge, and "Take" on pool rows. */
    departments?: boolean;
    c: Conversation;
    selected: boolean;
    onPress: (c: Conversation) => void;
    onInfo?: (c: Conversation) => void;
    /** Opens everything that can be done, or one part of it. */
    onActions: (c: Conversation, view: ActionsView) => void;
    me?: string;
    can: { assign: boolean; reply: boolean; tag: boolean };
    now: number;
}) {
    const { t, intl } = useI18n();
    const { colors, scheme } = useTheme();
    const haptics = useHaptics();
    const toast = useToast();
    const action = useConversationAction(c.id);
    const name = contactLabel(t, c.contact);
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

    // Departments mode: a waiting row of a department is taken from the
    // pool (the server checks membership); otherwise assign it to me.
    const pool = departments && !c.assignee && Boolean(c.department);
    const take = (pool || can.assign) && me && !mine;
    const takeAction = () =>
        pool
            ? action.mutate(
                  { kind: 'take' },
                  {
                      onSuccess: () =>
                          toast.show(t('departments.inbox.taken'), 'success'),
                      onError: (err) =>
                          toast.show(errorMessage(t, err), 'error'),
                  },
              )
            : run({ kind: 'assign', assigneeId: me! });

    // As in WhatsApp: right for the quick thing (read, else take it), left
    // for "more" and closing.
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
        : take
          ? [
                {
                    key: 'mine',
                    label: pool
                        ? t('departments.inbox.take')
                        : t('inbox.swipe.mine'),
                    icon: UserCheck,
                    color: '#0F766E',
                    onPress: takeAction,
                },
            ]
          : [];
    const trailing: SwipeAction[] = [
        {
            key: 'more',
            label: t('inbox.swipe.more'),
            icon: Ellipsis,
            color: '#5A5C65',
            onPress: () => onActions(c, 'menu'),
        },
    ];
    if (can.reply)
        trailing.push({
            key: 'toggle',
            label: toggle.label,
            icon: c.status === 'open' ? Lock : LockOpen,
            color: c.status === 'open' ? '#3B4CCA' : '#1F6F43',
            onPress: () => run({ kind: toggle.kind }),
        });
    const menu: MenuItem[] = [
        {
            id: 'read',
            title: t('inbox.swipe.read'),
            icon: 'checkmark.message',
            hidden: !unread,
        },
        {
            id: 'mine',
            title: pool ? t('departments.inbox.take') : t('inbox.swipe.mine'),
            icon: 'person.crop.circle.badge.checkmark',
            hidden: !take,
        },
        {
            id: 'assign',
            title: t('inbox.actions.assignTo'),
            icon: 'person.2',
            hidden: !can.assign,
        },
        {
            id: 'handoff',
            title: t('inbox.actions.handoff'),
            icon: 'arrow.triangle.branch',
            hidden: !can.reply,
        },
        {
            id: 'labels',
            title: t('inbox.actions.labels'),
            icon: 'tag',
            hidden: !can.tag,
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
            hidden: !can.reply,
        },
    ];
    const onMenu = (id: string) => {
        if (id === 'read') run({ kind: 'read' });
        else if (id === 'mine' && me) takeAction();
        else if (id === 'info') onInfo?.(c);
        else if (id === 'toggle') run({ kind: toggle.kind });
        else if (id === 'assign' || id === 'handoff' || id === 'labels')
            onActions(c, id);
    };

    // Handed over: how long the customer can still be written to freely.
    const win = windowState(c, now);
    const left =
        c.pending_handoff_id && c.status === 'open' && win.open
            ? t('inbox.chat.windowLeft', {
                  time: formatDuration(win.msLeft, intl),
              })
            : '';

    const a11y = [
        name,
        preview.text,
        unread ? t('inbox.list.unread', { count: c.unread_count }) : '',
        c.owner_type === 'ai' ? t('inbox.list.ai') : '',
        c.assignee ? t('inbox.list.assignedTo', { name: c.assignee.name }) : '',
        c.pending_handoff_id ? t('inbox.list.waitingHuman') : '',
        left,
        departments && c.department ? c.department.name : '',
        departments && c.routing_state === 'pending'
            ? t('departments.inbox.routing')
            : '',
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
                <PreviewIcon
                    color={
                        softColors(HUES[PREVIEW_HUES[preview.icon!]], scheme).fg
                    }
                    size={15}
                />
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
            {departments && c.routing_state === 'pending' ? (
                <Pill label={t('departments.inbox.routing')} tone="warning" />
            ) : departments && c.department ? (
                <Pill label={c.department.name} />
            ) : null}
            {departments && c.access === 'read_only' ? (
                <Pill label={t('departments.inbox.readOnly')} />
            ) : null}
            {c.pending_handoff_id ? (
                <Hand color={colors.warning} size={16} />
            ) : null}
            {c.status === 'closed' ? (
                <Lock color={colors.textMuted} size={14} />
            ) : null}
            <CountBadge count={c.unread_count} />
        </View>
    );

    // Android: no swipe actions; the horizontal drag fought the list's
    // scroll and the tab pager. The long-press menu and the accessibility
    // actions keep the same actions.
    const swipeLeading = Platform.OS === 'android' ? [] : leading;
    const swipeTrailing = Platform.OS === 'android' ? [] : trailing;
    return (
        <SwipeCell leading={swipeLeading} trailing={swipeTrailing}>
            <ContextMenu items={menu} onSelect={onMenu} title={name}>
                {({ onLongPress }) => (
                    <Cell
                        testID="conversation-row"
                        leading={<RowAvatar c={c} name={name} />}
                        title={name}
                        strong={unread}
                        meta={timeLabel(t, c.last_message_at, now, intl)}
                        metaAccent={unread}
                        subtitle={
                            left ? (
                                <View style={{ gap: 4 }}>
                                    {subtitle}
                                    <TimeLeft text={left} />
                                </View>
                            ) : (
                                subtitle
                            )
                        }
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
    initialChip,
    onSelect,
    onInfo,
    query = '',
    top,
}: {
    selectedId?: string;
    /** A link's chip (widgets, the panel's inbox filters); a new one replaces the pick. */
    initialChip?: InboxChip;
    onSelect: (c: Conversation) => void;
    onInfo?: (c: Conversation) => void;
    query?: string;
    /** Above the chips, scrolling with the list (the waiting strip). */
    top?: ReactNode;
}) {
    const { t } = useI18n();
    const { colors, spacing } = useTheme();
    const { ws } = useApi();
    const can = useCan();
    const me = useMe();
    const tags = useTags();
    const readAll = can('conversations.read_all');
    const chips = chipsFor(readAll);
    // Until the person picks one, the first chip for their role (which
    // changes once /me loads).
    const [picked, setChip] = useState<InboxChip | null>(initialChip ?? null);
    const [linkedChip, setLinkedChip] = useState(initialChip);
    if (initialChip !== linkedChip) {
        setLinkedChip(initialChip);
        if (initialChip) setChip(initialChip);
    }
    const chip = picked && chips.includes(picked) ? picked : chips[0]!;
    const [status, setStatus] = useState<Status>('open');
    const [tagId, setTagId] = useState<string | undefined>();
    const mode = useDepartmentsMode();
    const [departmentId, setDepartmentId] = useState<string | undefined>();
    const f = {
        ...chipFilters(chip, { readAll, status, tagId, q: query }),
        ...(mode && departmentId ? { departmentId } : {}),
    };
    const waitingHuman = useWaitingHumanCount();
    const counts = useTabCounts();
    // The server counts open conversations, without any other filter.
    const plain =
        status === 'open' && !tagId && !query.trim() && !f.departmentId;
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
                    <FilterChip
                        key={c}
                        testID={`inbox-chip-${c}`}
                        icon={CHIP_LOOK[c].icon}
                        hue={CHIP_LOOK[c].hue}
                        label={t(`inbox.chips.${c}`)}
                        count={
                            c === 'waitingHuman'
                                ? shownCount(waitingHuman || undefined)
                                : plain && c in counts
                                  ? shownCount(counts[c as keyof TabCounts])
                                  : undefined
                        }
                        selected={chip === c}
                        onPress={() => setChip(c)}
                    />
                ))}
                {mode ? (
                    <DepartmentPicker
                        departments={
                            readAll
                                ? mode.departments
                                : mode.departments.filter((d) =>
                                      mode.mine.includes(d.id),
                                  )
                        }
                        value={departmentId}
                        onChange={setDepartmentId}
                    />
                ) : null}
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
                    <FilterChip
                        icon={Tag}
                        hue="pink"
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
                    <FilterChip
                        icon={CircleDot}
                        hue="teal"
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
            <DisconnectedBanner conversations={items} />
        </View>
    );

    const canAssign = can('conversations.assign');
    const canReply = can('conversations.reply');
    const canTag = can('contacts.update');
    const rights = useMemo(
        () => ({ assign: canAssign, reply: canReply, tag: canTag }),
        [canAssign, canReply, canTag],
    );
    // What the person does with one conversation; the sheet keeps it while
    // it closes.
    const [acting, setActing] = useState<{
        c: Conversation;
        view: ActionsView;
        open: boolean;
    } | null>(null);
    const openActions = useCallback(
        (c: Conversation, view: ActionsView) =>
            setActing({ c, view, open: true }),
        [],
    );

    const renderItem: ListRenderItem<Conversation> = ({ item }) => (
        <Row
            c={item}
            selected={item.id === selectedId}
            onPress={onSelect}
            onInfo={onInfo}
            me={myId}
            onActions={openActions}
            can={rights}
            now={now}
            departments={Boolean(mode)}
        />
    );

    const filtered =
        chip !== chips[0] ||
        status !== 'open' ||
        tagId ||
        query ||
        (mode && departmentId);
    const refresh = useBrandRefresh({
        refreshing: list.isRefetching && !list.isFetchingNextPage,
        onRefresh: () => void list.refetch(),
    });
    return (
        <>
            <FlashList
                testID="inbox-list"
                data={items}
                keyExtractor={(c) => c.id}
                renderItem={renderItem}
                extraData={selectedId}
                ListHeaderComponent={
                    <View>
                        {refresh.indicator}
                        {top}
                        {header}
                    </View>
                }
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
                refreshControl={refresh.refreshControl}
                {...refresh.scrollProps}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
            />
            {acting ? (
                <ActionsSheet
                    // The current copy: live updates show while it is open.
                    c={items.find((x) => x.id === acting.c.id) ?? acting.c}
                    visible={acting.open}
                    initialView={acting.view}
                    onClose={() =>
                        setActing((a) => (a ? { ...a, open: false } : a))
                    }
                    windowOpen={windowState(acting.c, now).open}
                    onQueue={(body, preview) =>
                        queueMessage(
                            ws.id,
                            acting.c.id,
                            { type: 'raw', body, preview },
                            acting.c.phone_number.id,
                        )
                    }
                    // A template needs its values: they are filled in the chat.
                    onOfferTemplate={() => onSelect(acting.c)}
                />
            ) : null}
        </>
    );
}
