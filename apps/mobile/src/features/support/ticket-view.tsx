import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { Stack } from 'expo-router';
import { ArrowUp, LifeBuoy, Plus, Star } from 'lucide-react-native';
import {
    createContext,
    forwardRef,
    useContext,
    useMemo,
    useState,
} from 'react';
import {
    ActivityIndicator,
    Platform,
    Pressable,
    Text,
    TextInput,
    View,
    type ScrollViewProps,
} from 'react-native';
import {
    KeyboardChatScrollView,
    KeyboardStickyView,
    type KeyboardChatScrollViewRef,
} from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n, useT } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    ActionMenu,
    Avatar,
    HeaderTextButton,
    MAX_FONT_SCALE,
    NativeButton,
    SheetField,
    StateView,
    systemType,
    useToast,
} from '@/ui/kit';

import {
    canRate,
    useCloseTicket,
    useRateTicket,
    useReplyTicket,
    useTicket,
    type SupportAttachment,
    type TicketDetail,
} from './api';
import {
    AttachmentChips,
    AttachmentList,
    useAttachmentUpload,
} from './attachments';
import { MarkdownToolbar, useMarkdownInput } from './markdown-editor';
import { MarkdownView } from './markdown-view';
import { Muted, Pill, STATUS_TONE } from './parts';

const EVENTS = new Set([
    'status',
    'priority',
    'category',
    'assigned',
    'merged',
    'merged_from',
    'support_access',
    'auto_closed',
    'rated',
]);

type Message = TicketDetail['messages'][number];
type Row =
    | { key: string; kind: 'intro' }
    | { key: string; kind: 'event'; m: Message }
    | { key: string; kind: 'message'; m: Message }
    | { key: string; kind: 'merged' }
    | { key: string; kind: 'rating' };

/** The rows of a ticket's thread, oldest first. */
function threadRows(ticket: TicketDetail): Row[] {
    const rows: Row[] = [{ key: 'intro', kind: 'intro' }];
    for (const m of ticket.messages) {
        if (m.internal) continue;
        rows.push(
            m.author_kind === 'system' || m.event
                ? { key: m.id, kind: 'event', m }
                : { key: m.id, kind: 'message', m },
        );
    }
    if (ticket.merged_into) rows.push({ key: 'merged', kind: 'merged' });
    if (ticket.rating || canRate(ticket))
        rows.push({ key: 'rating', kind: 'rating' });
    return rows;
}

export function NoTicketSelected() {
    const t = useT();
    return (
        <StateView
            kind="empty"
            icon={LifeBuoy}
            title={t('support.selectTicket')}
        />
    );
}

/**
 * A ticket as a chat: what was asked, then the conversation with Messora
 * support (your messages on the right in the brand colour), events as
 * lines, the rating, and the reply composer on the keyboard. `embedded`
 * is the tablet's detail pane, which draws its own small header; on
 * phones the title and close/reopen sit in the native header.
 */
export function TicketView({
    id,
    embedded = false,
}: {
    id: string;
    embedded?: boolean;
}) {
    const t = useT();
    const q = useTicket(id);
    const title = !embedded ? (
        <Stack.Screen options={{ title: t('support.title') }} />
    ) : null;
    if (q.isPending)
        return (
            <>
                {title}
                <StateView kind="loading" />
            </>
        );
    if (q.isError || !q.data)
        return (
            <>
                {title}
                <StateView
                    kind="error"
                    body={errorMessage(t, q.error)}
                    onRetry={() => void q.refetch()}
                />
            </>
        );
    return <TicketBody ticket={q.data} embedded={embedded} />;
}

/** Hands the bottom inset to the thread's scroll view. */
const ChatOffset = createContext(0);

const ChatScrollView = forwardRef<KeyboardChatScrollViewRef, ScrollViewProps>(
    function ChatScrollView(props, ref) {
        const offset = useContext(ChatOffset);
        return (
            <KeyboardChatScrollView
                ref={ref}
                {...props}
                offset={offset}
                keyboardLiftBehavior="always"
            />
        );
    },
);

function TicketBody({
    ticket,
    embedded,
}: {
    ticket: TicketDetail;
    embedded: boolean;
}) {
    const t = useT();
    const toast = useToast();
    const insets = useSafeAreaInsets();
    const { colors, spacing } = useTheme();
    const close = useCloseTicket(ticket.id);
    const merged = ticket.merged_into;
    const finished = ticket.status === 'resolved' || ticket.status === 'closed';
    const rows = useMemo(() => threadRows(ticket), [ticket]);
    const bottom = !embedded || Platform.OS === 'ios' ? insets.bottom : 0;

    const toggle = () =>
        close.mutate(!finished, {
            onError: (err) => toast.show(errorMessage(t, err), 'error'),
        });
    const toggleButton = ticket.can_reply ? (
        <HeaderTextButton
            testID="ticket-toggle"
            label={finished ? t('support.reopen') : t('support.close')}
            loading={close.isPending}
            onPress={toggle}
        />
    ) : null;

    const renderItem: ListRenderItem<Row> = ({ item }) => {
        switch (item.kind) {
            case 'intro':
                return <Intro ticket={ticket} />;
            case 'event':
                return <EventLine m={item.m} />;
            case 'message':
                return <Bubble m={item.m} />;
            case 'merged':
                return (
                    <View style={{ padding: spacing.lg }}>
                        <Muted center>
                            {t('support.merged', {
                                number: merged?.number ?? '',
                            })}
                        </Muted>
                    </View>
                );
            case 'rating':
                return ticket.rating ? (
                    <View
                        accessible
                        accessibilityLabel={t('support.rating.given', {
                            count: ticket.rating,
                        })}
                        style={{
                            alignItems: 'center',
                            gap: spacing.xxs,
                            padding: spacing.lg,
                        }}
                    >
                        <Stars value={ticket.rating} />
                        {ticket.rating_comment ? (
                            <Muted center>{ticket.rating_comment}</Muted>
                        ) : null}
                    </View>
                ) : (
                    <RatingCard id={ticket.id} />
                );
        }
    };

    return (
        <View testID="ticket-view" style={{ flex: 1 }}>
            {!embedded ? (
                <Stack.Screen
                    options={{
                        title: ticket.number,
                        headerRight: toggleButton
                            ? () => toggleButton
                            : undefined,
                    }}
                />
            ) : (
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                        paddingHorizontal: spacing.lg,
                        paddingVertical: spacing.sm,
                        borderBottomWidth: 1,
                        borderBottomColor: colors.border,
                    }}
                >
                    <Text
                        role="heading"
                        numberOfLines={1}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.headline,
                            { color: colors.text, flex: 1 },
                        ]}
                    >
                        {ticket.number}
                    </Text>
                    {toggleButton}
                </View>
            )}
            <ChatOffset.Provider value={bottom}>
                <FlashList
                    testID="ticket-thread"
                    data={rows}
                    keyExtractor={(r) => r.key}
                    renderItem={renderItem}
                    getItemType={(r) => r.kind}
                    renderScrollComponent={ChatScrollView}
                    maintainVisibleContentPosition={{
                        startRenderingFromBottom: true,
                        autoscrollToBottomThreshold: 0.2,
                        animateAutoScrollToBottom: true,
                    }}
                    contentContainerStyle={{ paddingVertical: spacing.sm }}
                    keyboardShouldPersistTaps="handled"
                    keyboardDismissMode="interactive"
                />
            </ChatOffset.Provider>
            {ticket.can_reply && !merged ? (
                <KeyboardStickyView offset={{ closed: 0, opened: bottom }}>
                    <Composer
                        id={ticket.id}
                        finished={finished}
                        bottom={bottom}
                    />
                </KeyboardStickyView>
            ) : (
                <View style={{ height: bottom }} />
            )}
        </View>
    );
}

/** What was asked: number, category, status, subject and description. */
function Intro({ ticket }: { ticket: TicketDetail }) {
    const t = useT();
    const { intl } = useI18n();
    const { colors, spacing } = useTheme();
    return (
        <View
            style={{
                margin: spacing.lg,
                marginBottom: spacing.sm,
                padding: spacing.lg,
                gap: spacing.sm,
                borderRadius: 16,
                backgroundColor: colors.surface,
                borderWidth: Platform.OS === 'ios' ? 0 : 1,
                borderColor: colors.border,
            }}
        >
            <Muted>
                {ticket.number} · {ticket.category} ·{' '}
                {formatWhen(ticket.created_at, intl)}
            </Muted>
            <Text
                role="heading"
                selectable
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[systemType.title, { color: colors.text }]}
            >
                {ticket.subject}
            </Text>
            <View
                style={{
                    flexDirection: 'row',
                    gap: spacing.xs,
                    flexWrap: 'wrap',
                }}
            >
                <Pill
                    tone={STATUS_TONE[ticket.status]}
                    label={t(`support.status.${ticket.status}`)}
                />
                {ticket.priority !== 'normal' ? (
                    <Pill label={t(`support.priority.${ticket.priority}`)} />
                ) : null}
            </View>
            <Muted>{ticket.created_by?.name ?? t('support.you')}</Muted>
            <MarkdownView
                source={ticket.description}
                testID="ticket-description-view"
            />
            <AttachmentList items={ticket.attachments} />
        </View>
    );
}

function EventLine({ m }: { m: Message }) {
    const t = useT();
    const { intl } = useI18n();
    const { colors, spacing } = useTheme();
    const key = m.event && EVENTS.has(m.event) ? m.event : 'other';
    return (
        <View style={{ alignItems: 'center', padding: spacing.sm }}>
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.caption,
                    {
                        color: colors.textMuted,
                        backgroundColor: colors.surfaceSunken,
                        paddingHorizontal: spacing.md,
                        paddingVertical: 4,
                        borderRadius: 10,
                        overflow: 'hidden',
                    },
                ]}
            >
                {t(`support.events.${key}` as MessageKey)} ·{' '}
                {formatWhen(m.created_at, intl)}
            </Text>
        </View>
    );
}

/** A message: support on the left with its avatar, yours on the right. */
function Bubble({ m }: { m: Message }) {
    const t = useT();
    const { intl } = useI18n();
    const { colors, spacing } = useTheme();
    const support = m.author_kind === 'support';
    const name =
        m.author?.name ?? (support ? t('support.team') : t('support.you'));
    const meta = `${name}${support ? ` · ${t('support.team')}` : ''} · ${formatWhen(m.created_at, intl)}`;
    return (
        <View
            testID={`ticket-message-${m.id}`}
            style={{
                flexDirection: 'row',
                justifyContent: support ? 'flex-start' : 'flex-end',
                alignItems: 'flex-end',
                gap: spacing.sm,
                paddingHorizontal: spacing.md,
                paddingVertical: 3,
            }}
        >
            {support ? <Avatar name={name} size={28} /> : null}
            <View
                style={{
                    maxWidth: '82%',
                    gap: spacing.xs,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.sm,
                    borderRadius: 18,
                    borderBottomLeftRadius: support ? 4 : 18,
                    borderBottomRightRadius: support ? 18 : 4,
                    backgroundColor: support ? colors.surface : colors.primary,
                    borderWidth: support ? 1 : 0,
                    borderColor: colors.border,
                }}
            >
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.caption,
                        {
                            color: support
                                ? colors.textMuted
                                : colors.onPrimary,
                            opacity: support ? 1 : 0.85,
                        },
                    ]}
                >
                    {meta}
                </Text>
                <MarkdownView source={m.body} inverse={!support} />
                <AttachmentList items={m.attachments} />
            </View>
        </View>
    );
}

/** The reply bar: "+" (files, formatting), the text and send. */
function Composer({
    id,
    finished,
    bottom,
}: {
    id: string;
    finished: boolean;
    bottom: number;
}) {
    const t = useT();
    const toast = useToast();
    const { colors, spacing } = useTheme();
    const reply = useReplyTicket(id);
    const [body, setBody] = useState('');
    const [files, setFiles] = useState<SupportAttachment[]>([]);
    const [formatting, setFormatting] = useState(false);
    const md = useMarkdownInput(body, setBody);
    const up = useAttachmentUpload({ value: files, onChange: setFiles });
    const send = () => {
        if (!body.trim()) return;
        reply.mutate(
            {
                body: body.trim(),
                ...(files.length
                    ? { attachment_ids: files.map((f) => f.id) }
                    : {}),
            },
            {
                onSuccess: () => {
                    setBody('');
                    setFiles([]);
                },
                onError: (err) => toast.show(errorMessage(t, err), 'error'),
            },
        );
    };
    return (
        <View
            testID="ticket-composer"
            style={{
                backgroundColor: colors.surface,
                borderTopWidth: 1,
                borderTopColor: colors.border,
                paddingHorizontal: spacing.sm,
                paddingTop: spacing.xs,
                paddingBottom: Math.max(bottom, spacing.sm),
                gap: spacing.xs,
            }}
        >
            {files.length ? (
                <View style={{ paddingHorizontal: spacing.xs }}>
                    <AttachmentChips value={files} onRemove={up.remove} />
                </View>
            ) : null}
            {formatting ? <MarkdownToolbar onFormat={md.format} /> : null}
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'flex-end',
                    gap: spacing.xs,
                }}
            >
                <ActionMenu
                    label={t('support.attach.title')}
                    testID="ticket-reply-more"
                    items={[
                        {
                            id: 'photos',
                            title: t('support.attach.screenshot'),
                            icon: 'photo.on.rectangle',
                        },
                        {
                            id: 'camera',
                            title: t('library.fromCamera'),
                            icon: 'camera',
                        },
                        {
                            id: 'files',
                            title: t('library.fromFiles'),
                            icon: 'doc',
                        },
                        {
                            id: 'format',
                            title: t('support.md.toolbar'),
                            icon: 'textformat',
                            checked: formatting,
                        },
                    ]}
                    onSelect={(sel) => {
                        if (sel === 'format') setFormatting((f) => !f);
                        else if (
                            sel === 'photos' ||
                            sel === 'camera' ||
                            sel === 'files'
                        )
                            void up.add(sel);
                    }}
                >
                    <View
                        style={{
                            width: 40,
                            height: 40,
                            alignItems: 'center',
                            justifyContent: 'center',
                        }}
                    >
                        {up.busy ? (
                            <ActivityIndicator color={colors.primary} />
                        ) : (
                            <Plus color={colors.primary} size={24} />
                        )}
                    </View>
                </ActionMenu>
                <TextInput
                    {...md.input}
                    testID="ticket-reply"
                    accessibilityLabel={t('support.reply')}
                    placeholder={
                        finished
                            ? t('support.replyReopens')
                            : t('support.replyPlaceholder')
                    }
                    placeholderTextColor={colors.textMuted}
                    selectionColor={colors.primary}
                    cursorColor={colors.primary}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    maxLength={20000}
                    multiline
                    style={[
                        systemType.body,
                        {
                            flex: 1,
                            color: colors.text,
                            backgroundColor: colors.surfaceSunken,
                            borderRadius: 20,
                            paddingHorizontal: spacing.md,
                            paddingTop: 9,
                            paddingBottom: 9,
                            minHeight: 40,
                            maxHeight: 140,
                        },
                    ]}
                />
                {reply.isPending ? (
                    <View
                        style={{
                            width: 40,
                            height: 40,
                            alignItems: 'center',
                            justifyContent: 'center',
                        }}
                    >
                        <ActivityIndicator
                            color={colors.primary}
                            accessibilityLabel={t('common.send')}
                        />
                    </View>
                ) : (
                    <Pressable
                        testID="ticket-reply-send"
                        role="button"
                        accessibilityLabel={t('common.send')}
                        accessibilityState={{ disabled: !body.trim() }}
                        disabled={!body.trim()}
                        onPress={send}
                        style={{
                            width: 40,
                            height: 40,
                            borderRadius: 20,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: body.trim()
                                ? colors.primary
                                : colors.surfaceSunken,
                        }}
                    >
                        <ArrowUp
                            color={
                                body.trim()
                                    ? colors.onPrimary
                                    : colors.textMuted
                            }
                            size={22}
                        />
                    </Pressable>
                )}
            </View>
        </View>
    );
}

function Stars({
    value,
    onChange,
}: {
    value: number;
    onChange?: (v: number) => void;
}) {
    const t = useT();
    const { colors } = useTheme();
    return (
        <View
            style={{ flexDirection: 'row' }}
            role={onChange ? 'radiogroup' : undefined}
        >
            {[1, 2, 3, 4, 5].map((n) => {
                const icon = (
                    <Star
                        size={26}
                        color={n <= value ? colors.warning : colors.textMuted}
                        fill={n <= value ? colors.warning : 'transparent'}
                    />
                );
                if (!onChange) return <View key={n}>{icon}</View>;
                return (
                    <Pressable
                        key={n}
                        testID={`rating-${n}`}
                        role="radio"
                        accessibilityLabel={t('support.rating.stars', {
                            count: n,
                        })}
                        accessibilityState={{ checked: n === value }}
                        onPress={() => onChange(n)}
                        style={{
                            width: 44,
                            height: 44,
                            alignItems: 'center',
                            justifyContent: 'center',
                        }}
                    >
                        {icon}
                    </Pressable>
                );
            })}
        </View>
    );
}

function RatingCard({ id }: { id: string }) {
    const t = useT();
    const toast = useToast();
    const { colors, spacing } = useTheme();
    const rate = useRateTicket(id);
    const [stars, setStars] = useState(0);
    const [comment, setComment] = useState('');
    return (
        <View
            testID="ticket-rating"
            style={{
                margin: spacing.lg,
                padding: spacing.lg,
                gap: spacing.sm,
                borderRadius: 16,
                alignItems: 'center',
                backgroundColor: colors.surface,
                borderWidth: Platform.OS === 'ios' ? 0 : 1,
                borderColor: colors.border,
            }}
        >
            <Text
                role="heading"
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[systemType.headline, { color: colors.text }]}
            >
                {t('support.rating.title')}
            </Text>
            <Stars value={stars} onChange={setStars} />
            <SheetField
                label={t('support.rating.comment')}
                value={comment}
                onChangeText={setComment}
                maxLength={2000}
                placeholder={t('common.optional')}
                style={{ alignSelf: 'stretch' }}
            />
            <NativeButton
                testID="rating-send"
                label={t('support.rating.send')}
                disabled={stars === 0}
                loading={rate.isPending}
                block
                onPress={() =>
                    rate.mutate(
                        {
                            rating: stars,
                            ...(comment.trim()
                                ? { comment: comment.trim() }
                                : {}),
                        },
                        {
                            onSuccess: () =>
                                toast.show(
                                    t('support.rating.thanks'),
                                    'success',
                                ),
                            onError: (err) =>
                                toast.show(errorMessage(t, err), 'error'),
                        },
                    )
                }
            />
        </View>
    );
}
