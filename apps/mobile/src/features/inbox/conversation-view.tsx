import { FlashList, type FlashListRef } from '@shopify/flash-list';
import * as Clipboard from 'expo-clipboard';
import { Stack, useRouter } from 'expo-router';
import {
    ChevronDown,
    Clock,
    LayoutTemplate,
    Lock,
    StickyNote,
    UserX,
} from 'lucide-react-native';
import {
    createContext,
    forwardRef,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    Platform,
    Pressable,
    Text,
    View,
    type ScrollViewProps,
} from 'react-native';
import {
    KeyboardChatScrollView,
    KeyboardGestureArea,
    type KeyboardChatScrollViewRef,
} from 'react-native-keyboard-controller';
import Animated, { type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { useApi, useCan, useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { contactLabel } from '@/features/contacts/label';
import { useI18n } from '@/i18n/i18n';
import { discard, outbox, retry, useOutboxItems } from '@/outbox/outbox';
import { queueMessage } from '@/outbox/runner';
import { OfflineBanner } from '@/ui/error-boundary';
import { DisconnectedBanner } from './disconnected-banner';
import {
    CountBadge,
    NativeButton,
    StateView,
    systemType,
    useToast,
    type MenuItem,
} from '@/ui/kit';

import { ActionsSheet } from './actions-sheet';
import {
    useConversation,
    useConversationAction,
    useEvents,
    useMessages,
    useNotes,
    useSendReaction,
    useSetAutoReply,
} from './api';
import {
    DayPill,
    EventLine,
    MessageBubble,
    NoteBubble,
    OutboxBubble,
    ReactionLine,
    CustomerNoticeLine,
    SystemLine,
    UnreadLine,
    type BubbleContext,
} from './chat/bubble';
import {
    AttachGrid,
    AttachPanel,
    type AttachChoice,
    type PanelPage,
} from './chat/attach-panel';
import { ChatComposer, type ComposerHandle } from './chat/composer';
import { EmojiSheet } from './chat/emoji-sheet';
import { createHold, HoldMenu, type HoldRequest } from './chat/hold-menu';
import {
    HandoffPage,
    OffersPage,
    QuickPage,
    TemplatesPage,
} from './chat/panel-pages';
import { ChatMenu, ChatTitle } from './chat/header';
import { MessageInfoSheet } from './chat/info-sheet';
import { nextReaction, ownReaction } from './chat/reactions';
import { ReactionsSheet } from './chat/reactions-sheet';
import { chatPalette } from './chat/palette';
import { saveNotice, saveToPhone, type SaveOutcome } from './chat/save';
import type { Saveable } from './chat/save-logic';
import {
    buildChat,
    countNewSince,
    messageSnippet,
    rowIndexOf,
    rowType,
    stickyIndices,
    type ChatRow,
    type Quote,
} from './chat/thread';
import { useDock } from './chat/use-dock';
import { startOfDay, useNow } from './chat/use-now';
import { Wallpaper } from './chat/wallpaper';
import { buildTimeline, mergeMessages, windowState } from './format';
import { useConversationSLA } from '@/features/tickets/api';
import { slaBadge } from '@/features/tickets/logic';
import { useConversationChannel } from './live';
import { useAuthHeaders } from './media';

type InboxMessage = Schemas['InboxMessage'];

/** What the thread's scroll view needs from the screen. */
const ChatScrollContext = createContext<{
    offset: number;
    onEndVisible: (visible: boolean) => void;
    /** The attachment panel's room, and when to stand still (`useDock`). */
    extra?: SharedValue<number>;
    freeze?: SharedValue<boolean>;
}>({ offset: 0, onEndVisible: () => undefined });

/**
 * The thread's scroll view: keyboard-controller's chat scroll view, which
 * lifts the messages with the keyboard (and follows the interactive
 * swipe-down on iOS) without a layout jump.
 */
const ChatScrollView = forwardRef<KeyboardChatScrollViewRef, ScrollViewProps>(
    function ChatScrollView(props, ref) {
        const { offset, onEndVisible, extra, freeze } =
            useContext(ChatScrollContext);
        return (
            <KeyboardChatScrollView
                ref={ref}
                {...props}
                offset={offset}
                keyboardLiftBehavior="always"
                extraContentPadding={extra}
                freeze={freeze}
                onEndVisible={onEndVisible}
            />
        );
    },
);

/**
 * One conversation, WhatsApp-style: the header (avatar, name, window
 * countdown; a tap opens the contact panel), the thread over Messora's
 * wallpaper (grouped bubbles with tails, day pills that stick, the unread
 * line, notes and events, swipe to reply, long-press menus, jump to the
 * latest), and the composer on the keyboard or on the attachment panel, or,
 * with the 24-hour window closed, the template sender. `native` puts the header in the native
 * navigation bar (phones); tablets draw it beside the list.
 */
export function ConversationView({
    id,
    native = false,
}: {
    id: string;
    native?: boolean;
}) {
    const { t, intl } = useI18n();
    const toast = useToast();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { colors, scheme } = useTheme();
    const { ws } = useApi();
    const can = useCan();
    const me = useMe();
    const conversation = useConversation(id);
    const messages = useMessages(id);
    const notes = useNotes(id);
    const events = useEvents(id);
    const pending = useOutboxItems(ws.id, id);
    const headers = useAuthHeaders(ws);
    const action = useConversationAction(id);
    const react = useSendReaction(id);
    const { mutate: setAutoReply } = useSetAutoReply(id);
    const palette = useMemo(
        () => chatPalette(scheme, colors),
        [scheme, colors],
    );
    // The list's handle in state: callbacks built during render use it.
    const [list, setList] = useState<FlashListRef<ChatRow> | null>(null);
    const readOnce = useRef<string | null>(null);
    const [unreadAtOpen, setUnreadAtOpen] = useState<number | null>(null);
    const [replyTo, setReplyTo] = useState<Quote | null>(null);
    const [info, setInfo] = useState<InboxMessage | null>(null);
    const [reactionsOf, setReactionsOf] = useState<InboxMessage | null>(null);
    const [emojiFor, setEmojiFor] = useState<InboxMessage | null>(null);
    const [actions, setActions] = useState<'assign' | 'labels' | null>(null);
    const [templateId, setTemplateId] = useState<string | undefined>();
    const [size, setSize] = useState({ width: 0, height: 0 });
    const { width } = size;
    const composer = useRef<ComposerHandle>(null);
    // The message held down, with its menu.
    const [held, setHeld] = useState<HoldRequest | null>(null);
    const [hold] = useState(() => createHold(setHeld));
    const letGo = useCallback(() => setHeld(null), []);
    // Phones: the chat covers the tabs and reaches the screen's bottom.
    // Tablets: beside the list; iPad's tab bar sits on top, so the home
    // indicator's inset still applies, while Android's bottom bar takes it.
    const bottom = native || Platform.OS === 'ios' ? insets.bottom : 0;
    const dock = useDock<PanelPage>(bottom);
    // Whether the panel's page was reached from its icons.
    const [viaGrid, setViaGrid] = useState(false);
    const [atEnd, setAtEnd] = useState(true);
    const [highlight, setHighlight] = useState<string | null>(null);
    const [noting, setNoting] = useState(false);
    // When the person left the bottom: newer customer messages count for
    // the jump-to-latest badge.
    const [leftAt, setLeftAt] = useState(0);
    useConversationChannel(id);

    const c = conversation.data;
    // The header keeps its own countdown; the composer only needs to know
    // within a minute that the window closed.
    const now = useNow(60_000);
    const today = startOfDay(now);
    const win = c ? windowState(c, now) : { open: false as const };
    const canReply = can('conversations.reply');
    const replyOpen = win.open && canReply && !c?.contact.opted_out;

    // The unread count when the conversation opened places the "unread"
    // line (kept while the visit lasts).
    if (c && unreadAtOpen === null) setUnreadAtOpen(c.unread_count);
    // Opening marks the conversation read (once per visit).
    useEffect(() => {
        if (!c || c.unread_count === 0 || readOnce.current === c.id) return;
        readOnce.current = c.id;
        action.mutate({ kind: 'read' });
    }, [c, action]);

    const loaded = useMemo(
        () => mergeMessages(messages.data?.pages.map((p) => p.data) ?? []),
        [messages.data],
    );
    const rows = useMemo(
        () =>
            buildChat(
                buildTimeline(
                    {
                        messages: loaded,
                        notes: notes.data,
                        events: events.data,
                        outbox: pending,
                        complete: messages.hasNextPage === false,
                    },
                    t,
                    today,
                    intl,
                ),
                t,
                { unread: unreadAtOpen ?? 0 },
            ),
        [
            loaded,
            messages.hasNextPage,
            notes.data,
            events.data,
            pending,
            t,
            today,
            intl,
            unreadAtOpen,
        ],
    );
    const sticky = useMemo(() => stickyIndices(rows), [rows]);

    // Follow new messages only while the end is in view, as WhatsApp does:
    // a new last row (a message arrived or was sent) scrolls to the end
    // when the person was already there; otherwise the jump button counts it.
    const atEndRef = useRef(true);
    useEffect(() => {
        atEndRef.current = atEnd;
    }, [atEnd]);
    const lastKey = rows.length ? rows[rows.length - 1]!.key : null;
    const prevLastKey = useRef(lastKey);
    useEffect(() => {
        if (lastKey === prevLastKey.current) return;
        const first = prevLastKey.current === null;
        prevLastKey.current = lastKey;
        if (!first && atEndRef.current)
            requestAnimationFrame(
                () => void list?.scrollToEnd({ animated: true }),
            );
    }, [lastKey, list]);

    const newBelow = atEnd ? 0 : countNewSince(loaded, leftAt);
    const onEndVisible = useCallback((visible: boolean) => {
        setAtEnd(visible);
        if (!visible) setLeftAt(Date.now());
    }, []);

    const name = c ? contactLabel(t, c.contact) : '';
    const openInfo = useCallback(
        () => router.push({ pathname: '/inbox/info', params: { id } }),
        [router, id],
    );
    const jumpTo = useCallback(
        (messageId: string) => {
            const index = rowIndexOf(rows, messageId);
            if (index < 0) return;
            void list?.scrollToIndex({
                index,
                animated: true,
                viewPosition: 0.4,
            });
            setHighlight(messageId);
            setTimeout(() => setHighlight(null), 1400);
        },
        [rows, list],
    );
    const toLatest = () => {
        void list?.scrollToEnd({ animated: true });
    };
    /** After sending from the panel: the thread is still coming down. */
    const closeAtEnd = () => {
        dock.close();
        toLatest();
        setTimeout(toLatest, 700);
    };

    const canReact = replyOpen && can('messages.send');
    const reactMutate = react.mutate;
    const meId = me.data?.user.id;
    const meName = me.data?.user.name;
    // Sends a reaction ('' removes it); the bubble changes at once.
    const sendReaction = useCallback(
        (m: InboxMessage, emoji: string) =>
            reactMutate(
                {
                    messageId: m.id,
                    emoji,
                    by: {
                        type: 'member',
                        ...(meId ? { member_id: meId } : {}),
                        ...(meName ? { name: meName } : {}),
                    },
                },
                {
                    onError: (err) => toast.show(errorMessage(t, err), 'error'),
                },
            ),
        [reactMutate, meId, meName, toast, t],
    );
    const save = useCallback(
        async (item: Saveable, sayWhenSlow = false): Promise<SaveOutcome> => {
            // A long video or a slow network: the menu is gone by now.
            const slow = sayWhenSlow
                ? setTimeout(
                      () => toast.show(t('inbox.save.saving'), 'info'),
                      800,
                  )
                : undefined;
            try {
                return await saveToPhone(item, { ws, headers, t });
            } finally {
                clearTimeout(slow);
            }
        },
        [ws, headers, t, toast],
    );
    // Stable while nothing it depends on changes: bubbles are memoised.
    // Only while the recognition is on (older servers do not say).
    const canAutoReply =
        Boolean(c?.auto_reply_recognition) && can('conversations.reply');
    const markAutoReply = useCallback(
        (m: InboxMessage, automatic: boolean) =>
            setAutoReply(
                { messageId: m.id, automatic },
                {
                    onSuccess: () =>
                        toast.show(
                            t(
                                automatic
                                    ? 'inbox.autoReply.markedAutomatic'
                                    : 'inbox.autoReply.markedReal',
                            ),
                            'success',
                        ),
                    onError: (err) => toast.show(errorMessage(t, err), 'error'),
                },
            ),
        [setAutoReply, toast, t],
    );
    const ctx = useMemo<BubbleContext | null>(
        () =>
            c
                ? {
                      ws,
                      conversationId: id,
                      headers,
                      palette,
                      maxWidth: Math.max(
                          220,
                          Math.min(560, Math.round((width || 360) * 0.8)),
                      ),
                      contactName: name,
                      myId: meId,
                      canReply: replyOpen,
                      canReact,
                      onReply: (m) =>
                          setReplyTo(
                              m.wamid
                                  ? {
                                        wamid: m.wamid,
                                        messageId: m.id,
                                        from:
                                            m.direction === 'outbound'
                                                ? 'you'
                                                : 'contact',
                                        text: messageSnippet(t, m),
                                        type: m.type,
                                    }
                                  : null,
                          ),
                      // The same emoji again (or "remove") clears it.
                      onReact: (m, emoji) =>
                          sendReaction(
                              m,
                              emoji &&
                                  nextReaction(ownReaction(m.reactions), emoji),
                          ),
                      hold,
                      onMoreReactions: setEmojiFor,
                      onReactions: setReactionsOf,
                      onInfo: setInfo,
                      onAutoReply: canAutoReply ? markAutoReply : undefined,
                      onCopy: (text) =>
                          void Clipboard.setStringAsync(text).then(() =>
                              toast.show(t('common.copied'), 'success'),
                          ),
                      onSave: (item) =>
                          void save(item, true).then((outcome) => {
                              const n = saveNotice(item, outcome);
                              if (n) toast.show(t(n.key), n.tone);
                          }),
                      saveQuietly: async (item) => {
                          const outcome = await save(item);
                          const n = saveNotice(item, outcome);
                          return {
                              message: n ? t(n.key) : '',
                              ok: outcome === 'saved',
                          };
                      },
                      onJump: jumpTo,
                      onRetry: (item) =>
                          outbox.update((l) => retry(l, item.id)),
                      onDiscard: (item) =>
                          outbox.update((l) => discard(l, item.id)),
                  }
                : null,
        [
            c,
            ws,
            id,
            headers,
            palette,
            width,
            name,
            meId,
            replyOpen,
            canReact,
            canAutoReply,
            markAutoReply,
            t,
            hold,
            sendReaction,
            save,
            toast,
            jumpTo,
        ],
    );

    const { extra, freeze } = dock;
    const scrollContext = useMemo(
        () => ({ offset: bottom, onEndVisible, extra, freeze }),
        [bottom, onEndVisible, extra, freeze],
    );

    if (!c && conversation.isError)
        return (
            <StateView
                kind="error"
                body={errorMessage(t, conversation.error)}
                onRetry={() => void conversation.refetch()}
            />
        );
    if (!c || !ctx) return <StateView kind="loading" />;

    const queue = (payload: Parameters<typeof queueMessage>[2]) =>
        queueMessage(ws.id, id, payload, c.phone_number.id, loaded[0]?.id);

    // The panel's pages, opened on their own (the header's menu, the closed
    // window) or from its icons.
    const openPage = (page: PanelPage, tall = false) => {
        setViaGrid(false);
        dock.open(page, { tall });
    };
    const openTemplates = (tid?: string) => {
        setTemplateId(tid);
        openPage('templates', Boolean(tid) || !replyOpen);
    };
    const backToGrid = () => {
        if (viaGrid) dock.go('grid');
        else dock.close();
    };
    const pickAttachment = (choice: AttachChoice) => {
        switch (choice) {
            case 'templates':
                setTemplateId(undefined);
                setViaGrid(true);
                dock.go('templates');
                break;
            case 'quick':
            case 'offers':
                setViaGrid(true);
                dock.go(choice);
                break;
            case 'handoff':
                setViaGrid(true);
                dock.go('handoff', { tall: true });
                break;
            case 'note':
                // The field takes the focus: the keyboard replaces the panel.
                composer.current?.attach('note');
                break;
            default:
                dock.close();
                composer.current?.attach(choice);
        }
    };

    const myId = meId;
    const menu: MenuItem[] = [
        {
            id: 'info',
            title: t('inbox.info.title'),
            icon: 'person.crop.circle',
        },
        {
            id: 'mine',
            title: t('inbox.actions.assignMe'),
            icon: 'person.crop.circle.badge.checkmark',
            hidden: !(
                can('conversations.assign') &&
                myId &&
                c.assignee?.id !== myId
            ),
        },
        {
            id: 'takeover',
            title: t('inbox.actions.takeover'),
            icon: 'hand.raised',
            hidden: !(canReply && c.owner_type === 'ai'),
        },
        {
            id: 'manage',
            title: '',
            inline: true,
            children: [
                {
                    id: 'assign',
                    title: t('inbox.actions.assignTo'),
                    icon: 'person.2',
                    hidden: !can('conversations.assign'),
                },
                {
                    id: 'handoff',
                    title: t('inbox.actions.handoff'),
                    icon: 'arrow.triangle.branch',
                    hidden: !canReply,
                },
                {
                    id: 'labels',
                    title: t('inbox.actions.labels'),
                    icon: 'tag',
                    hidden: !can('contacts.update'),
                },
                {
                    id: 'offer',
                    title: t('inbox.actions.offer'),
                    icon: 'gift',
                    hidden: !canReply,
                },
                {
                    id: 'template',
                    title: t('inbox.thread.sendTemplate'),
                    icon: 'text.bubble',
                    hidden: !canReply,
                },
            ],
        },
        {
            id: 'toggle',
            title:
                c.status === 'open'
                    ? t('inbox.actions.close')
                    : t('inbox.actions.reopen'),
            icon: c.status === 'open' ? 'lock' : 'lock.open',
            destructive: c.status === 'open',
            hidden: !canReply,
        },
    ];
    const onMenu = (key: string) => {
        const run = (a: Parameters<typeof action.mutate>[0], done: string) =>
            action.mutate(a, {
                onSuccess: () => toast.show(done, 'success'),
                onError: (err) => toast.show(errorMessage(t, err), 'error'),
            });
        switch (key) {
            case 'info':
                openInfo();
                break;
            case 'mine':
                if (myId)
                    run(
                        { kind: 'assign', assigneeId: myId },
                        t('inbox.actions.assigned', {
                            name: me.data?.user.name ?? '',
                        }),
                    );
                break;
            case 'takeover':
                run({ kind: 'takeover' }, t('inbox.actions.takenOver'));
                break;
            case 'assign':
            case 'labels':
                setActions(key);
                break;
            case 'handoff':
                openPage('handoff', true);
                break;
            case 'offer':
                openPage('offers');
                break;
            case 'template':
                openTemplates();
                break;
            case 'toggle':
                run(
                    { kind: c.status === 'open' ? 'close' : 'reopen' },
                    c.status === 'open'
                        ? t('inbox.actions.closed')
                        : t('inbox.actions.reopened'),
                );
                break;
        }
    };

    const renderItem = ({ item }: { item: ChatRow }) => {
        switch (item.kind) {
            case 'day':
                return <DayPill label={item.label} palette={palette} />;
            case 'unread':
                return <UnreadLine count={item.count} palette={palette} />;
            case 'imported':
                return (
                    <SystemLine
                        text={t('inbox.chat.importEnd')}
                        palette={palette}
                        testID="import-end"
                    />
                );
            case 'message':
                return (
                    <MessageBubble
                        m={item.message}
                        bubble={item}
                        ctx={ctx}
                        highlighted={highlight === item.message.id}
                        lifted={held?.key === item.message.id}
                    />
                );
            case 'outbox':
                return (
                    <OutboxBubble
                        item={item.item}
                        bubble={item}
                        ctx={ctx}
                        lifted={held?.key === item.item.id}
                    />
                );
            case 'note':
                return (
                    <NoteBubble
                        note={item.note}
                        ctx={ctx}
                        lifted={held?.key === item.note.id}
                    />
                );
            case 'event':
                return <EventLine event={item.event} palette={palette} />;
            case 'customer-notice':
                return (
                    <CustomerNoticeLine
                        m={item.message}
                        palette={palette}
                        onPress={() =>
                            toast.show(t('inbox.chat.customer.revokeHint'))
                        }
                    />
                );
            case 'reaction':
                return (
                    <ReactionLine
                        m={item.message}
                        contactName={name}
                        palette={palette}
                    />
                );
        }
    };

    // Rows also draw from these; the list renders them again on a change.
    const rowState = `${highlight ?? ''} ${held?.key ?? ''}`;
    const thread = (
        <FlashList
            ref={setList}
            testID="thread"
            accessibilityLabel={t('inbox.thread.messages')}
            data={rows}
            keyExtractor={(r) => r.key}
            renderItem={renderItem}
            getItemType={rowType}
            extraData={rowState}
            stickyHeaderIndices={sticky}
            renderScrollComponent={ChatScrollView}
            // No autoscrollToBottomThreshold: bubbles measured while
            // scrolling up change the content height, and the threshold took
            // that for a new message and pulled the thread back down. New
            // messages scroll to the end in the effect above instead.
            maintainVisibleContentPosition={{
                startRenderingFromBottom: true,
            }}
            onStartReachedThreshold={0.4}
            onStartReached={() => {
                if (messages.hasNextPage && !messages.isFetchingNextPage)
                    void messages.fetchNextPage();
            }}
            ListHeaderComponent={
                messages.isFetchingNextPage ? (
                    <Text
                        style={[
                            systemType.footnote,
                            {
                                color: palette.onPill,
                                textAlign: 'center',
                                padding: 12,
                            },
                        ]}
                    >
                        {t('inbox.thread.loadOlder')}
                    </Text>
                ) : null
            }
            ListEmptyComponent={
                messages.isPending ? (
                    <StateView kind="loading" />
                ) : (
                    <Text
                        style={[
                            systemType.subhead,
                            {
                                color: palette.onPill,
                                textAlign: 'center',
                                padding: 32,
                            },
                        ]}
                    >
                        {t('inbox.thread.empty')}
                    </Text>
                )
            }
            contentContainerStyle={{ paddingTop: 8, paddingBottom: 10 }}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
        />
    );

    return (
        <View
            style={{ flex: 1 }}
            onLayout={(e) =>
                setSize({
                    width: e.nativeEvent.layout.width,
                    height: e.nativeEvent.layout.height,
                })
            }
        >
            {native ? (
                <Stack.Screen
                    options={{
                        headerTitle: () => (
                            <ChatTitle c={c} onPress={openInfo} />
                        ),
                        headerTitleAlign: 'left',
                        headerRight: () => (
                            <ChatMenu items={menu} onSelect={onMenu} />
                        ),
                    }}
                />
            ) : (
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                        paddingHorizontal: 16,
                        paddingVertical: 8,
                        backgroundColor: colors.background,
                        borderBottomWidth: 0.5,
                        borderBottomColor: colors.border,
                    }}
                >
                    <ChatTitle c={c} onPress={openInfo} inline />
                    <ChatMenu items={menu} onSelect={onMenu} />
                </View>
            )}
            <View style={{ flex: 1 }}>
                <Wallpaper color={palette.wallpaper} ink={palette.pattern} />
                <OfflineBanner />
                <DisconnectedBanner conversations={[c]} />
                {c.access === 'read_only' ? (
                    <Banner
                        icon={<Lock color={colors.textMuted} size={16} />}
                        text={t('departments.inbox.readOnly')}
                    />
                ) : null}
                {c.department ? <SlaBanner id={c.id} /> : null}
                {c.contact.opted_out ? (
                    <Banner
                        icon={<UserX color={colors.danger} size={16} />}
                        text={t('inbox.thread.optedOut')}
                    />
                ) : c.owner_type === 'ai' && canReply ? (
                    <Banner
                        text={t('inbox.thread.aiReplying')}
                        action={{
                            label: t('inbox.actions.takeover'),
                            onPress: () => onMenu('takeover'),
                        }}
                    />
                ) : null}
                <ChatScrollContext.Provider value={scrollContext}>
                    {Platform.OS === 'android' ? (
                        <KeyboardGestureArea
                            interpolator="ios"
                            offset={60}
                            style={{ flex: 1 }}
                        >
                            {thread}
                        </KeyboardGestureArea>
                    ) : (
                        thread
                    )}
                </ChatScrollContext.Provider>
                {!atEnd ? (
                    // Above the composer, wherever that stands.
                    <Animated.View
                        style={[
                            { position: 'absolute', right: 12, bottom: 12 },
                            dock.composerStyle,
                        ]}
                    >
                        <Pressable
                            testID="jump-latest"
                            role="button"
                            accessibilityLabel={
                                newBelow
                                    ? `${t('inbox.chat.jumpLatest')}, ${t('inbox.chat.newBelow', { count: newBelow })}`
                                    : t('inbox.chat.jumpLatest')
                            }
                            onPress={toLatest}
                            style={{
                                width: 40,
                                height: 40,
                                borderRadius: 20,
                                alignItems: 'center',
                                justifyContent: 'center',
                                backgroundColor: palette.pill,
                                ...Platform.select({
                                    ios: {
                                        shadowColor: '#000',
                                        shadowOpacity: 0.15,
                                        shadowRadius: 4,
                                        shadowOffset: { width: 0, height: 2 },
                                    },
                                    android: { elevation: 3 },
                                }),
                            }}
                        >
                            <ChevronDown color={palette.onPill} size={22} />
                            {newBelow ? (
                                <View
                                    style={{
                                        position: 'absolute',
                                        top: -6,
                                        right: -4,
                                    }}
                                >
                                    <CountBadge count={newBelow} />
                                </View>
                            ) : null}
                        </Pressable>
                    </Animated.View>
                ) : null}
            </View>
            <Animated.View style={dock.composerStyle}>
                {replyOpen || !canReply || noting ? (
                    <ChatComposer
                        ref={composer}
                        key={replyOpen ? 'reply' : 'note'}
                        noteOnly={!replyOpen}
                        onExitNote={() => setNoting(false)}
                        conversationId={id}
                        palette={palette}
                        contactName={name}
                        replyTo={replyTo}
                        onCancelReply={() => setReplyTo(null)}
                        bottomInset={bottom}
                        onSend={(body) => {
                            queue({
                                type: 'text',
                                body,
                                ...(replyTo ? { replyTo: replyTo.wamid } : {}),
                            });
                            setReplyTo(null);
                            toLatest();
                        }}
                        onSendMedia={(media) => {
                            queue({
                                type: 'media',
                                media,
                                ...(replyTo ? { replyTo: replyTo.wamid } : {}),
                            });
                            setReplyTo(null);
                            toLatest();
                        }}
                        onSendRaw={(body, preview) =>
                            queue({ type: 'raw', body, preview })
                        }
                        panelOpen={dock.page !== null}
                        onOpenPanel={() => openPage('grid')}
                        onFocus={dock.toKeyboard}
                    />
                ) : (
                    <WindowClosedBar
                        bottom={bottom}
                        optedOut={c.contact.opted_out}
                        onTemplate={() => openTemplates()}
                        onNote={() => setNoting(true)}
                    />
                )}
            </Animated.View>
            <AttachPanel dock={dock} bottom={bottom} available={size.height}>
                {dock.page === 'grid' ? (
                    <AttachGrid
                        dock={dock}
                        can={(choice) =>
                            choice === 'library' ? can('library.read') : true
                        }
                        onPick={pickAttachment}
                    />
                ) : dock.page === 'templates' ? (
                    <TemplatesPage
                        key={templateId ?? 'list'}
                        dock={dock}
                        c={c}
                        ws={ws}
                        headers={headers}
                        initialId={templateId}
                        onBack={backToGrid}
                        onSend={(choice) => {
                            queue({
                                type: 'template',
                                name: choice.name,
                                language: choice.language,
                                params: choice.params as
                                    Record<string, unknown> | undefined,
                                preview: choice.preview,
                            });
                            toast.show(t('inbox.template.sent'), 'success');
                            closeAtEnd();
                        }}
                    />
                ) : dock.page === 'quick' ? (
                    <QuickPage
                        dock={dock}
                        onBack={backToGrid}
                        onPick={(reply) => composer.current?.insert(reply)}
                    />
                ) : dock.page === 'offers' ? (
                    <OffersPage
                        dock={dock}
                        windowOpen={replyOpen}
                        onBack={backToGrid}
                        onSend={(body, preview) => {
                            queue({ type: 'raw', body, preview });
                            toast.show(t('inbox.actions.offerSent'), 'success');
                            closeAtEnd();
                        }}
                        onTemplate={(tid) => {
                            setTemplateId(tid);
                            dock.go('templates', { tall: true });
                        }}
                    />
                ) : dock.page === 'handoff' ? (
                    <HandoffPage dock={dock} c={c} onBack={backToGrid} />
                ) : null}
            </AttachPanel>
            <ActionsSheet
                visible={actions !== null}
                initialView={actions ?? 'menu'}
                onClose={() => setActions(null)}
                c={c}
                windowOpen={win.open}
                onQueue={(body, preview) =>
                    queue({ type: 'raw', body, preview })
                }
                onOfferTemplate={(tid) => openTemplates(tid)}
            />
            <HoldMenu handle={hold.attach} request={held} onClosed={letGo} />
            <EmojiSheet
                visible={emojiFor !== null}
                onClose={() => setEmojiFor(null)}
                onPick={(emoji) => emojiFor && ctx.onReact(emojiFor, emoji)}
            />
            <MessageInfoSheet
                message={info}
                onClose={() => setInfo(null)}
                palette={palette}
                onReal={
                    canAutoReply ? (m) => markAutoReply(m, false) : undefined
                }
                onSettings={
                    can('settings.read')
                        ? () => {
                              setInfo(null);
                              router.push('/settings/workspace' as never);
                          }
                        : undefined
                }
            />
            <ReactionsSheet
                // The loaded copy: realtime updates show while it is open.
                message={
                    reactionsOf
                        ? (loaded.find((m) => m.id === reactionsOf.id) ??
                          reactionsOf)
                        : null
                }
                onClose={() => setReactionsOf(null)}
                contactName={name}
                myId={meId}
                canReact={canReact}
                onRemove={(m) => sendReaction(m, '')}
            />
        </View>
    );
}

/** A slim bar under the header: opted out, or the AI replying. */
/**
 * Departments mode with SLA: the nearest response or resolution clock of
 * the conversation (hidden when none runs or SLA is not active).
 */
function SlaBanner({ id }: { id: string }) {
    const { t, intl } = useI18n();
    const { colors } = useTheme();
    const sla = useConversationSLA(id, true);
    const [now] = useState(() => Date.now());
    const badge = sla.data ? slaBadge(sla.data.clocks, now, 15) : null;
    if (!badge) return null;
    const color =
        badge.tone === 'danger'
            ? colors.danger
            : badge.tone === 'warning'
              ? colors.warning
              : colors.textMuted;
    return (
        <Banner
            icon={<Clock color={color} size={16} />}
            text={
                badge.due
                    ? t('tickets.sla.due', {
                          time: new Intl.DateTimeFormat(intl, {
                              timeStyle: 'short',
                          }).format(new Date(badge.due)),
                      })
                    : t('tickets.sla.breached')
            }
        />
    );
}

function Banner({
    icon,
    text,
    action,
}: {
    icon?: React.ReactNode;
    text: string;
    action?: { label: string; onPress: () => void };
}) {
    const { colors } = useTheme();
    return (
        <View
            accessibilityRole="summary"
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                paddingHorizontal: 16,
                paddingVertical: 8,
                backgroundColor: colors.surface,
                borderBottomWidth: 0.5,
                borderBottomColor: colors.border,
            }}
        >
            {icon}
            <Text
                style={[systemType.footnote, { color: colors.text, flex: 1 }]}
            >
                {text}
            </Text>
            {action ? (
                <NativeButton
                    label={action.label}
                    onPress={action.onPress}
                    variant="text"
                />
            ) : null}
        </View>
    );
}

/**
 * The 24-hour window is closed: WhatsApp allows only an approved
 * template, so the composer becomes this bar.
 */
function WindowClosedBar({
    bottom,
    optedOut,
    onTemplate,
    onNote,
}: {
    bottom: number;
    optedOut: boolean;
    onTemplate: () => void;
    onNote: () => void;
}) {
    const { t } = useI18n();
    const { colors, scheme } = useTheme();
    return (
        <View
            testID="window-closed"
            style={{
                paddingHorizontal: 16,
                paddingTop: 12,
                paddingBottom: bottom + 12,
                gap: 10,
                backgroundColor: scheme === 'dark' ? colors.surface : '#F6F6F8',
                borderTopWidth: 0.5,
                borderTopColor: colors.border,
            }}
        >
            <View
                style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}
            >
                <LayoutTemplate color={colors.warning} size={20} />
                <View style={{ flex: 1 }}>
                    <Text
                        style={[
                            systemType.subhead,
                            { color: colors.text, fontWeight: '600' },
                        ]}
                    >
                        {optedOut
                            ? t('inbox.thread.optedOut')
                            : t('inbox.chat.windowClosedTitle')}
                    </Text>
                    {!optedOut ? (
                        <Text
                            style={[
                                systemType.footnote,
                                { color: colors.textMuted },
                            ]}
                        >
                            {t('inbox.chat.windowClosedBody')}
                        </Text>
                    ) : null}
                </View>
            </View>
            {!optedOut ? (
                <Pressable
                    testID="composer-template"
                    role="button"
                    accessibilityLabel={t('inbox.thread.sendTemplate')}
                    onPress={onTemplate}
                    style={({ pressed }) => ({
                        minHeight: 46,
                        borderRadius: Platform.OS === 'ios' ? 12 : 23,
                        flexDirection: 'row',
                        gap: 8,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: colors.primary,
                        opacity: pressed ? 0.85 : 1,
                    })}
                >
                    <LayoutTemplate color={colors.onPrimary} size={18} />
                    <Text
                        style={[
                            systemType.headline,
                            { color: colors.onPrimary },
                        ]}
                    >
                        {t('inbox.thread.sendTemplate')}
                    </Text>
                </Pressable>
            ) : null}
            <Pressable
                testID="window-note"
                role="button"
                accessibilityLabel={t('inbox.attach.note')}
                onPress={onNote}
                style={{
                    minHeight: 40,
                    flexDirection: 'row',
                    gap: 6,
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                <StickyNote color={colors.primary} size={16} />
                <Text style={[systemType.subhead, { color: colors.primary }]}>
                    {t('inbox.attach.note')}
                </Text>
            </Pressable>
        </View>
    );
}
