import {
    Bot,
    ChevronLeft,
    Clock,
    EllipsisVertical,
    UserX,
} from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
    FlatList,
    KeyboardAvoidingView,
    Platform,
    View,
    type ListRenderItem,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/error-message';
import { useApi, useCan } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { discard, outbox, retry, useOutboxItems } from '@/outbox/outbox';
import { queueMessage } from '@/outbox/runner';
import {
    Avatar,
    Banner,
    Button,
    ErrorState,
    IconButton,
    LoadingState,
    OfflineBanner,
    Text,
    useToast,
} from '@/ui';

import { ActionsSheet } from './actions-sheet';
import {
    useConversation,
    useConversationAction,
    useEvents,
    useMessages,
    useNotes,
} from './api';
import {
    DayLine,
    EventLine,
    MessageBubble,
    NoteCard,
    OutboxBubble,
} from './bubble';
import { Composer } from './composer';
import {
    buildTimeline,
    formatDuration,
    mergeMessages,
    windowState,
    type TimelineItem,
} from './format';
import { useConversationChannel } from './live';
import { useAuthHeaders } from './media';
import { TemplateSheet } from './template-sheet';

/** Re-renders every minute (the window's countdown). */
function useMinute(): number {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), 60_000);
        return () => clearInterval(id);
    }, []);
    return now;
}

/**
 * One conversation: header with the 24-hour window, the thread (messages,
 * notes, events and the outbox) and the composer. `onBack` is set on
 * phones (pushed screen); on tablets it sits beside the list.
 */
export function ConversationView({
    id,
    onBack,
}: {
    id: string;
    onBack?: () => void;
}) {
    const { t, intl } = useI18n();
    const toast = useToast();
    const insets = useSafeAreaInsets();
    const { colors, spacing } = useTheme();
    const { split } = useLayout();
    const { ws } = useApi();
    const can = useCan();
    const conversation = useConversation(id);
    const messages = useMessages(id);
    const notes = useNotes(id);
    const events = useEvents(id);
    const pending = useOutboxItems(ws.id, id);
    const headers = useAuthHeaders(ws);
    const markRead = useConversationAction(id);
    const now = useMinute();
    const [actions, setActions] = useState(false);
    const [templateOpen, setTemplateOpen] = useState(false);
    const [templateId, setTemplateId] = useState<string | undefined>();
    const readOnce = useRef<string | null>(null);
    useConversationChannel(id);

    const c = conversation.data;
    const win = c ? windowState(c, now) : { open: false as const };

    // Opening an unread conversation marks it read (once per visit).
    useEffect(() => {
        if (!c || c.unread_count === 0 || readOnce.current === c.id) return;
        readOnce.current = c.id;
        markRead.mutate({ kind: 'read' });
    }, [c, markRead]);

    const timeline = useMemo(() => {
        const pages = messages.data?.pages.map((p) => p.data) ?? [];
        const items = buildTimeline(
            {
                messages: mergeMessages(pages),
                notes: notes.data,
                events: events.data,
                outbox: pending,
                complete: messages.hasNextPage === false,
            },
            t,
            now,
            intl,
        );
        return items.reverse();
    }, [
        messages.data,
        messages.hasNextPage,
        notes.data,
        events.data,
        pending,
        t,
        now,
        intl,
    ]);

    if (!c && conversation.isError)
        return (
            <ErrorState
                body={errorMessage(t, conversation.error)}
                onRetry={() => void conversation.refetch()}
            />
        );
    if (!c) return <LoadingState />;

    const name = c.contact.name || c.contact.profile_name || c.contact.phone;
    const queueText = (body: string) =>
        queueMessage(ws.id, id, { type: 'text', body }, c.phone_number.id);

    const renderItem: ListRenderItem<TimelineItem> = ({ item }) => {
        switch (item.kind) {
            case 'day':
                return <DayLine label={item.label} />;
            case 'message':
                return (
                    <MessageBubble
                        m={item.message}
                        ws={ws}
                        conversationId={id}
                        headers={headers}
                    />
                );
            case 'note':
                return <NoteCard note={item.note} />;
            case 'event':
                return <EventLine event={item.event} />;
            case 'outbox':
                return (
                    <OutboxBubble
                        item={item.item}
                        onRetry={() =>
                            outbox.update((l) => retry(l, item.item.id))
                        }
                        onDiscard={() =>
                            outbox.update((l) => discard(l, item.item.id))
                        }
                    />
                );
        }
    };

    return (
        <KeyboardAvoidingView
            style={{ flex: 1, backgroundColor: colors.background }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            keyboardVerticalOffset={0}
        >
            <View
                style={{
                    paddingTop: split ? spacing.sm : insets.top,
                    backgroundColor: colors.surface,
                    borderBottomWidth: 1,
                    borderBottomColor: colors.border,
                }}
            >
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                        paddingHorizontal: onBack ? spacing.xs : spacing.lg,
                        paddingVertical: spacing.sm,
                    }}
                >
                    {onBack ? (
                        <IconButton
                            testID="back"
                            icon={ChevronLeft}
                            label={t('common.back')}
                            size={24}
                            onPress={onBack}
                        />
                    ) : null}
                    <Avatar name={name} size={38} />
                    <View style={{ flex: 1 }}>
                        <Text
                            variant="bodyStrong"
                            numberOfLines={1}
                            role="heading"
                        >
                            {name}
                        </Text>
                        <View
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 4,
                            }}
                        >
                            <Clock
                                color={
                                    win.open ? colors.success : colors.textMuted
                                }
                                size={12}
                            />
                            <Text
                                variant="caption"
                                color="textMuted"
                                numberOfLines={1}
                                testID="window-state"
                            >
                                {win.open
                                    ? t('inbox.thread.windowLeft', {
                                          time: formatDuration(
                                              win.msLeft,
                                              intl,
                                          ),
                                      })
                                    : t('inbox.thread.windowClosed')}
                                {' · '}
                                {c.contact.phone}
                            </Text>
                        </View>
                    </View>
                    <IconButton
                        testID="conversation-actions"
                        icon={EllipsisVertical}
                        label={t('inbox.actions.title')}
                        onPress={() => setActions(true)}
                    />
                </View>
                {c.contact.opted_out ? (
                    <View
                        style={{
                            paddingHorizontal: spacing.lg,
                            paddingBottom: spacing.sm,
                        }}
                    >
                        <Banner
                            tone="danger"
                            icon={UserX}
                            title={t('inbox.thread.optedOut')}
                        />
                    </View>
                ) : c.owner_type === 'ai' ? (
                    <View
                        style={{
                            paddingHorizontal: spacing.lg,
                            paddingBottom: spacing.sm,
                        }}
                    >
                        <Banner
                            tone="info"
                            icon={Bot}
                            title={t('inbox.thread.aiReplying')}
                            action={
                                can('conversations.reply') ? (
                                    <Button
                                        label={t('inbox.actions.takeover')}
                                        variant="secondary"
                                        onPress={() =>
                                            markRead.mutate(
                                                { kind: 'takeover' },
                                                {
                                                    onSuccess: () =>
                                                        toast.show(
                                                            t(
                                                                'inbox.actions.takenOver',
                                                            ),
                                                            'success',
                                                        ),
                                                    onError: (err) =>
                                                        toast.show(
                                                            errorMessage(
                                                                t,
                                                                err,
                                                            ),
                                                            'error',
                                                        ),
                                                },
                                            )
                                        }
                                    />
                                ) : undefined
                            }
                        />
                    </View>
                ) : null}
            </View>
            <OfflineBanner />
            <FlatList
                testID="thread"
                accessibilityLabel={t('inbox.thread.messages')}
                inverted
                data={timeline}
                keyExtractor={(i) => i.key}
                renderItem={renderItem}
                contentContainerStyle={{
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.md,
                }}
                onEndReachedThreshold={0.3}
                onEndReached={() => {
                    if (messages.hasNextPage && !messages.isFetchingNextPage)
                        void messages.fetchNextPage();
                }}
                ListFooterComponent={
                    messages.isFetchingNextPage ? (
                        <Text
                            variant="caption"
                            color="textMuted"
                            align="center"
                            style={{ padding: spacing.md }}
                        >
                            {t('inbox.thread.loadOlder')}
                        </Text>
                    ) : undefined
                }
                ListEmptyComponent={
                    messages.isPending ? (
                        <LoadingState />
                    ) : (
                        <Text
                            color="textMuted"
                            align="center"
                            style={{ padding: spacing.xl }}
                        >
                            {t('inbox.thread.empty')}
                        </Text>
                    )
                }
                keyboardDismissMode="interactive"
                keyboardShouldPersistTaps="handled"
                maintainVisibleContentPosition={{ minIndexForVisible: 1 }}
            />
            <View style={{ paddingBottom: split ? spacing.sm : insets.bottom }}>
                <Composer
                    ws={ws.id}
                    conversationId={id}
                    windowOpen={win.open}
                    onSend={queueText}
                    onSendMedia={(media) =>
                        queueMessage(
                            ws.id,
                            id,
                            { type: 'media', media },
                            c.phone_number.id,
                        )
                    }
                    onSendRaw={(body, preview) =>
                        queueMessage(
                            ws.id,
                            id,
                            { type: 'raw', body, preview },
                            c.phone_number.id,
                        )
                    }
                    onTemplate={() => {
                        setTemplateId(undefined);
                        setTemplateOpen(true);
                    }}
                />
            </View>
            <ActionsSheet
                visible={actions}
                onClose={() => setActions(false)}
                c={c}
                windowOpen={win.open}
                onQueue={(body, preview) =>
                    queueMessage(
                        ws.id,
                        id,
                        { type: 'raw', body, preview },
                        c.phone_number.id,
                    )
                }
                onOfferTemplate={(tid) => {
                    setTemplateId(tid);
                    setTemplateOpen(true);
                }}
            />
            <TemplateSheet
                visible={templateOpen}
                onClose={() => setTemplateOpen(false)}
                accountId={c.phone_number.account_id}
                ws={ws}
                headers={headers}
                initialTemplateId={templateId}
                onSend={(choice) => {
                    queueMessage(
                        ws.id,
                        id,
                        {
                            type: 'template',
                            name: choice.name,
                            language: choice.language,
                            params: choice.params as
                                Record<string, unknown> | undefined,
                            preview: choice.preview,
                        },
                        c.phone_number.id,
                    );
                    toast.show(t('inbox.template.sent'), 'success');
                }}
            />
        </KeyboardAvoidingView>
    );
}
