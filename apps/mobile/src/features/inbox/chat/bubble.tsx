import {
    Bot,
    CloudOff,
    FileText,
    Image as ImageIcon,
    MapPin,
    Mic,
    Reply,
    StickyNote,
    UserRound,
    Video,
} from 'lucide-react-native';
import { memo, useMemo, type ReactNode } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
    interpolate,
    useAnimatedStyle,
    useDerivedValue,
    useSharedValue,
    withSpring,
    type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import type { Schemas } from '@/api/client';
import { useHaptics } from '@/design/haptics';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import type { OutboxItem } from '@/outbox/outbox';
import { avatarColor } from '@/ui/avatar';
import { useOnline } from '@/ui/error-boundary';
import { ContextMenu, systemType, type MenuItem } from '@/ui/kit';
import type { Workspace } from '@/workspace/workspaces';

import { clockTime, eventText, kindLabel, ticks } from '../format';
import {
    AudioMedia,
    DocumentMedia,
    ImageMedia,
    VideoMedia,
    conversationMediaUrl,
    type Headers,
    type SaveFile,
} from '../media';
import { snapshotView, TemplateMessage } from '../template-view';
import { WaText } from '../wa-text';
import { metaSpacer } from './meta-logic';
import type { ChatPalette } from './palette';
import {
    looseReactionText,
    ownReaction,
    reactionBadge,
    reactionsLabel,
    REACTIONS,
} from './reactions';
import { saveableOf, type Saveable } from './save-logic';
import { REPLY_SWIPE, replyDrag, replyTriggered } from './swipe-logic';
import { outboxSnippet, type Bubble, type Quote } from './thread';
import { TickIcon } from './ticks';

type InboxMessage = Schemas['InboxMessage'];

export type BubbleContext = {
    ws: Workspace;
    conversationId: string;
    headers?: Headers;
    palette: ChatPalette;
    /** The widest a bubble may be (80% of the thread). */
    maxWidth: number;
    contactName: string;
    /** The signed-in member (their own reactions read "You"). */
    myId?: string;
    /** Replies (and reactions) are possible: the window is open. */
    canReply: boolean;
    canReact: boolean;
    onReply: (m: InboxMessage) => void;
    /** Picks an emoji in the menu ('' removes the reaction). */
    onReact: (m: InboxMessage, emoji: string) => void;
    /** Opens who reacted (a tap on the badge). */
    onReactions: (m: InboxMessage) => void;
    onInfo: (m: InboxMessage) => void;
    onCopy: (text: string) => void;
    /** Keeps a photo, video or document on the phone and says how it went. */
    onSave: (item: Saveable) => void;
    /** The same for the full-screen viewer, which shows the result itself. */
    saveQuietly: (item: Saveable) => ReturnType<SaveFile>;
    onJump: (messageId: string) => void;
    onRetry: (item: OutboxItem) => void;
    onDiscard: (item: OutboxItem) => void;
};

const TAIL_W = 8;

/** The bubble's tail, on the first bubble of a group. */
function Tail({ outbound, color }: { outbound: boolean; color: string }) {
    return (
        <Svg
            width={TAIL_W}
            height={13}
            style={{
                position: 'absolute',
                top: 0,
                [outbound ? 'right' : 'left']: -TAIL_W + 0.5,
            }}
            pointerEvents="none"
        >
            <Path
                d={
                    outbound
                        ? 'M0 0 H6.2 C7.6 0 8.3 1.6 7.3 2.7 L0 11 Z'
                        : 'M8 0 H1.8 C0.4 0 -0.3 1.6 0.7 2.7 L8 11 Z'
                }
                fill={color}
            />
        </Svg>
    );
}

/** Time and ticks, inside the bubble's last line. */
function Meta({
    at,
    status,
    outbound,
    palette,
    overlay,
    pending,
    offline,
}: {
    at: string;
    status?: InboxMessage['status'];
    outbound: boolean;
    palette: ChatPalette;
    /** White on a dark pill (over a photo). */
    overlay?: boolean;
    /** An outbox item: the clock, or the failed mark. */
    pending?: 'sending' | 'failed';
    offline?: boolean;
}) {
    const { intl, t } = useI18n();
    const { colors } = useTheme();
    const color = overlay ? '#FFFFFF' : palette.meta;
    const kind = pending
        ? pending === 'failed'
            ? 'failed'
            : 'clock'
        : outbound && status
          ? ticks(status)
          : null;
    return (
        <View
            style={[
                {
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 3,
                },
                overlay
                    ? {
                          backgroundColor: 'rgba(0,0,0,0.45)',
                          borderRadius: 9,
                          paddingHorizontal: 6,
                          paddingVertical: 1,
                      }
                    : null,
            ]}
        >
            <Text
                maxFontSizeMultiplier={1.3}
                style={[
                    systemType.caption2,
                    { color, fontVariant: ['tabular-nums'] },
                ]}
            >
                {clockTime(at, intl)}
            </Text>
            {offline ? <CloudOff color={color} size={12} /> : null}
            {kind ? (
                <TickIcon
                    kind={kind}
                    color={color}
                    readColor={overlay ? '#8FD3FF' : palette.read}
                    failedColor={colors.danger}
                    size={15}
                    label={
                        status
                            ? t(`inbox.status.${status}` as MessageKey)
                            : undefined
                    }
                />
            ) : null}
        </View>
    );
}

/**
 * Room for the time at the end of a text's last line (WhatsApp's trick):
 * figure spaces as wide as the time, plus the ticks on our messages, so a
 * short last line widens the bubble and a long one wraps before the time.
 * Spaces only (see `metaSpacer`): nothing in it can ever be drawn.
 */
function MetaSpacer({
    time,
    ticks,
    offline,
    fontSize,
}: {
    time: string;
    ticks: boolean;
    offline?: boolean;
    /** The surrounding text's size: the spaces take it. */
    fontSize?: number;
}) {
    return (
        <Text accessible={false} importantForAccessibility="no">
            {metaSpacer({
                time,
                ticks,
                offline,
                fontSize: fontSize ?? systemType.body.fontSize ?? 17,
            })}
        </Text>
    );
}

/** A quoted message inside a reply's bubble; a tap jumps to it. */
export function QuoteBlock({
    quote,
    palette,
    contactName,
    onJump,
    onCancel,
}: {
    quote: Quote;
    palette: ChatPalette;
    contactName: string;
    onJump?: (messageId: string) => void;
    /** The composer's bar: a close button. */
    onCancel?: ReactNode;
}) {
    const { t } = useI18n();
    const { colors } = useTheme();
    const who = quote.from === 'you' ? t('inbox.chat.you') : contactName;
    const bar =
        quote.from === 'you' ? colors.primary : avatarColor(contactName);
    const Icon =
        quote.type === 'image'
            ? ImageIcon
            : quote.type === 'video'
              ? Video
              : quote.type === 'audio'
                ? Mic
                : quote.type === 'document'
                  ? FileText
                  : null;
    const body = (
        <View
            style={{
                flexDirection: 'row',
                borderRadius: 8,
                overflow: 'hidden',
                backgroundColor: palette.quoteBg,
                minHeight: 44,
            }}
        >
            <View style={{ width: 4, backgroundColor: bar }} />
            <View
                style={{
                    flex: 1,
                    paddingHorizontal: 8,
                    paddingVertical: 5,
                    gap: 1,
                }}
            >
                <Text
                    numberOfLines={1}
                    style={[
                        systemType.footnote,
                        { color: bar, fontWeight: '600' },
                    ]}
                >
                    {who}
                </Text>
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                    }}
                >
                    {Icon ? <Icon color={palette.meta} size={13} /> : null}
                    <Text
                        numberOfLines={2}
                        style={[
                            systemType.footnote,
                            { color: palette.meta, flexShrink: 1 },
                        ]}
                    >
                        {quote.text || t('inbox.chat.quoteMissing')}
                    </Text>
                </View>
            </View>
            {onCancel}
        </View>
    );
    if (!onJump || !quote.messageId) return body;
    const id = quote.messageId;
    return (
        <Pressable
            role="button"
            accessibilityLabel={`${who}: ${quote.text}`}
            accessibilityHint={t('inbox.chat.jumpToQuoted')}
            onPress={() => onJump(id)}
        >
            {body}
        </Pressable>
    );
}

/** The bubble's frame: colour, corners, tail, width and spacing. */
function Frame({
    outbound,
    first,
    palette,
    maxWidth,
    bare,
    tight,
    children,
}: {
    outbound: boolean;
    first: boolean;
    palette: ChatPalette;
    maxWidth: number;
    /** Stickers: no background. */
    bare?: boolean;
    /** Photos and videos: a thin border around the media. */
    tight?: boolean;
    children: ReactNode;
}) {
    const color = outbound ? palette.outBubble : palette.inBubble;
    return (
        <View
            style={{
                maxWidth,
                minWidth: 76,
                borderRadius: 12,
                borderTopLeftRadius: first && !outbound && !bare ? 0 : 12,
                borderTopRightRadius: first && outbound && !bare ? 0 : 12,
                backgroundColor: bare ? 'transparent' : color,
                paddingHorizontal: tight || bare ? 3 : 8,
                paddingTop: tight || bare ? 3 : 5,
                paddingBottom: tight || bare ? 3 : 5,
                gap: 4,
                ...(bare
                    ? null
                    : Platform.select({
                          ios: {
                              shadowColor: '#000',
                              shadowOpacity: 0.06,
                              shadowRadius: 1,
                              shadowOffset: { width: 0, height: 1 },
                          },
                          android: { elevation: 1 },
                      })),
            }}
        >
            {first && !bare ? <Tail outbound={outbound} color={color} /> : null}
            {children}
        </View>
    );
}

/** The reply arrow behind a bubble: hidden until the bubble is dragged. */
function ReplyAction({
    progress,
    color,
}: {
    progress: SharedValue<number>;
    color: string;
}) {
    const style = useAnimatedStyle(() => ({
        opacity: interpolate(
            progress.value,
            [0, 0.35, 1],
            [0, 0.4, 1],
            'clamp',
        ),
        transform: [
            {
                scale: interpolate(progress.value, [0, 1], [0.6, 1], 'clamp'),
            },
        ],
    }));
    return (
        <View
            pointerEvents="none"
            style={{
                position: 'absolute',
                left: 0,
                top: 0,
                bottom: 0,
                width: 56,
                alignItems: 'center',
                justifyContent: 'center',
            }}
        >
            <Animated.View
                style={[
                    {
                        width: 30,
                        height: 30,
                        borderRadius: 15,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: 'rgba(0,0,0,0.12)',
                    },
                    style,
                ]}
            >
                <Reply color={color} size={16} />
            </Animated.View>
        </View>
    );
}

/**
 * Swipe right to reply, as on WhatsApp. A pan of its own (not a
 * swipeable row) so it can demand a clear move to the right and give up
 * on any vertical move: the thread's scroll always wins (`REPLY_SWIPE`).
 */
function SwipeToReply({
    enabled,
    onReply,
    color,
    children,
}: {
    enabled: boolean;
    onReply: () => void;
    color: string;
    children: ReactNode;
}) {
    const haptics = useHaptics();
    const drag = useSharedValue(0);
    const progress = useDerivedValue(() =>
        Math.min(1, drag.value / REPLY_SWIPE.threshold),
    );
    // Past the threshold: a tick of haptics once, a reply on letting go.
    const armed = useSharedValue(false);
    const pan = useMemo(
        () =>
            Gesture.Pan()
                .activeOffsetX(REPLY_SWIPE.activeOffsetX)
                .failOffsetY(REPLY_SWIPE.failOffsetY)
                .onUpdate((e) => {
                    drag.set(replyDrag(e.translationX));
                    const on = replyTriggered(e.translationX);
                    if (on && !armed.get()) haptics.selection();
                    armed.set(on);
                })
                .onEnd((e) => {
                    if (replyTriggered(e.translationX)) onReply();
                })
                .onFinalize(() => {
                    armed.set(false);
                    drag.set(withSpring(0, { damping: 20, stiffness: 260 }));
                })
                .runOnJS(true),
        [drag, armed, haptics, onReply],
    );
    const moved = useAnimatedStyle(() => ({
        transform: [{ translateX: drag.value }],
    }));
    if (!enabled) return <>{children}</>;
    return (
        <GestureDetector gesture={pan}>
            <View>
                <ReplyAction progress={progress} color={color} />
                <Animated.View style={moved}>{children}</Animated.View>
            </View>
        </GestureDetector>
    );
}

function openMap(query: string) {
    const q = encodeURIComponent(query);
    void Linking.openURL(
        Platform.OS === 'ios'
            ? `https://maps.apple.com/?q=${q}`
            : `geo:0,0?q=${q}`,
    );
}

/** What a message shows inside its bubble (and whether the time overlays it). */
function useContent(m: InboxMessage, ctx: BubbleContext) {
    const { t, intl } = useI18n();
    const outbound = m.direction === 'outbound';
    const { palette } = ctx;
    const media = m.media;
    const caption = m.type !== 'text' ? m.body?.trim() : '';
    const inner = Math.min(ctx.maxWidth - 6, 280);
    const time = clockTime(m.occurred_at || m.created_at, intl);
    const spacer = (fontSize?: number) => (
        <MetaSpacer time={time} ticks={outbound} fontSize={fontSize} />
    );
    const text = (body: string, room = true) => (
        <WaText
            text={body}
            system
            selectable={false}
            style={{ ...systemType.body, color: palette.onBubble }}
            linkColor={palette.link}
            codeBackground={palette.quoteBg}
            trailing={room ? spacer() : null}
        />
    );
    const saveable = saveableOf(m, ctx.ws, ctx.conversationId);
    const onSave = saveable ? () => ctx.saveQuietly(saveable) : undefined;
    if (m.template)
        return {
            node: (
                <View style={{ width: inner, paddingHorizontal: 2 }}>
                    <TemplateMessage
                        v={snapshotView(ctx.ws, ctx.conversationId, m.template)}
                        ws={ctx.ws}
                        headers={ctx.headers}
                        onSave={onSave}
                    />
                </View>
            ),
            metaBelow: true,
        };
    if (media && media.status === 'stored') {
        const uri = conversationMediaUrl(ctx.ws, ctx.conversationId, media.id);
        switch (m.type) {
            case 'image':
                return {
                    node: (
                        <>
                            <ImageMedia
                                uri={uri}
                                ws={ctx.ws}
                                headers={ctx.headers}
                                label={caption || kindLabel(t, 'image')}
                                width={inner}
                                radius={9}
                                onSave={onSave}
                            />
                            {caption ? (
                                <View style={{ paddingHorizontal: 5 }}>
                                    {text(caption)}
                                </View>
                            ) : null}
                        </>
                    ),
                    tight: true,
                    overlay: !caption,
                };
            case 'sticker':
                return {
                    node: (
                        <ImageMedia
                            uri={uri}
                            ws={ctx.ws}
                            headers={ctx.headers}
                            label={kindLabel(t, 'sticker')}
                            width={150}
                            height={150}
                            radius={0}
                        />
                    ),
                    bare: true,
                    overlay: true,
                };
            case 'video':
                return {
                    node: (
                        <>
                            <VideoMedia
                                uri={uri}
                                ws={ctx.ws}
                                headers={ctx.headers}
                                label={media.filename || kindLabel(t, 'video')}
                                width={inner}
                                radius={9}
                                onSave={onSave}
                            />
                            {caption ? (
                                <View style={{ paddingHorizontal: 5 }}>
                                    {text(caption)}
                                </View>
                            ) : null}
                        </>
                    ),
                    tight: true,
                    overlay: !caption,
                };
            case 'audio':
                return {
                    node: (
                        <AudioMedia
                            uri={uri}
                            ws={ctx.ws}
                            headers={ctx.headers}
                            seed={m.id}
                            tint={outbound ? palette.read : palette.quoteBar}
                            track={palette.meta}
                            textColor={palette.meta}
                        />
                    ),
                    metaBelow: true,
                };
            default:
                return {
                    node: (
                        <>
                            <DocumentMedia
                                uri={uri}
                                ws={ctx.ws}
                                headers={ctx.headers}
                                filename={
                                    media.filename || kindLabel(t, 'document')
                                }
                                mimeType={media.mime_type}
                                size={media.size_bytes}
                                intl={intl}
                                background={palette.quoteBg}
                                textColor={palette.onBubble}
                                mutedColor={palette.meta}
                            />
                            {caption ? text(caption) : null}
                        </>
                    ),
                    metaBelow: !caption,
                };
        }
    }
    if (media)
        return {
            node: (
                <Text
                    style={[
                        systemType.subhead,
                        { color: palette.meta, fontStyle: 'italic' },
                    ]}
                >
                    {media.status === 'failed'
                        ? t('inbox.media.failed')
                        : t('inbox.media.unavailable')}
                    {spacer(systemType.subhead.fontSize)}
                </Text>
            ),
        };
    if (m.type === 'location')
        return {
            node: (
                <Pressable
                    role="link"
                    accessibilityLabel={`${t('inbox.chat.location')}: ${m.body}`}
                    accessibilityHint={t('inbox.chat.openMap')}
                    disabled={!m.body?.trim()}
                    onPress={() => openMap(m.body)}
                    style={{
                        flexDirection: 'row',
                        gap: 8,
                        alignItems: 'center',
                        padding: 8,
                        borderRadius: 8,
                        backgroundColor: palette.quoteBg,
                        minWidth: 200,
                    }}
                >
                    <MapPin color={palette.quoteBar} size={22} />
                    <View style={{ flexShrink: 1 }}>
                        <Text
                            style={[
                                systemType.subhead,
                                { color: palette.onBubble, fontWeight: '600' },
                            ]}
                        >
                            {t('inbox.chat.location')}
                        </Text>
                        {m.body?.trim() ? (
                            <Text
                                style={[
                                    systemType.footnote,
                                    { color: palette.meta },
                                ]}
                            >
                                {m.body}
                            </Text>
                        ) : null}
                    </View>
                </Pressable>
            ),
            metaBelow: true,
        };
    if (m.type === 'contacts')
        return {
            node: (
                <View
                    style={{
                        flexDirection: 'row',
                        gap: 8,
                        alignItems: 'center',
                        padding: 8,
                        borderRadius: 8,
                        backgroundColor: palette.quoteBg,
                        minWidth: 200,
                    }}
                >
                    <UserRound color={palette.quoteBar} size={22} />
                    <Text
                        style={[
                            systemType.subhead,
                            { color: palette.onBubble, fontWeight: '600' },
                        ]}
                    >
                        {m.body?.trim() || t('inbox.chat.contactCard')}
                    </Text>
                </View>
            ),
            metaBelow: true,
        };
    if (
        m.type === 'text' ||
        m.type === 'button' ||
        m.type === 'interactive' ||
        m.body?.trim()
    )
        return { node: text(m.body || kindLabel(t, m.type)) };
    return {
        node: (
            <Text
                style={[
                    systemType.subhead,
                    { color: palette.meta, fontStyle: 'italic' },
                ]}
            >
                {kindLabel(t, m.type)} · {t('inbox.chat.unsupported')}
                {spacer(systemType.subhead.fontSize)}
            </Text>
        ),
    };
}

/** The text a message offers to copy. */
function copyText(m: InboxMessage): string {
    if (m.template?.body?.text) return m.template.body.text;
    return m.body?.trim() ?? '';
}

/** A WhatsApp message: bubble, quote, media, time and ticks, menu, swipe. */
export const MessageBubble = memo(function MessageBubble({
    m,
    bubble,
    ctx,
    highlighted,
}: {
    m: InboxMessage;
    bubble: Bubble;
    ctx: BubbleContext;
    highlighted?: boolean;
}) {
    const { t, intl } = useI18n();
    const { colors } = useTheme();
    const outbound = m.direction === 'outbound';
    const content = useContent(m, ctx);
    const { palette } = ctx;
    const ai = m.sent_by === 'ai' || m.source === 'ai';
    const at = m.occurred_at || m.created_at;
    const copy = copyText(m);
    const replyable = ctx.canReply && Boolean(m.wamid);
    const mine = ownReaction(m.reactions);
    const badge = reactionBadge(m.reactions);
    const reactable = ctx.canReact && Boolean(m.wamid);
    const saveable = saveableOf(m, ctx.ws, ctx.conversationId);
    const saveLabel =
        saveable?.kind === 'document'
            ? t('inbox.save.document')
            : t('inbox.save.toGallery');
    const menu: MenuItem[] = [
        {
            id: 'reply',
            title: t('inbox.chat.reply'),
            icon: 'arrowshape.turn.up.left',
            hidden: !replyable,
        },
        {
            id: 'react',
            title: t('inbox.chat.react'),
            icon: 'face.smiling',
            hidden: !reactable,
            children: [
                ...REACTIONS.map((e) => ({
                    id: `react:${e}`,
                    title: e,
                    checked: mine === e,
                })),
                {
                    id: 'unreact',
                    title: t('inbox.chat.removeReaction'),
                    icon: 'xmark.circle' as const,
                    destructive: true,
                    hidden: !mine,
                },
            ],
        },
        {
            id: 'copy',
            title: t('inbox.chat.copy'),
            icon: 'doc.on.doc',
            hidden: !copy,
        },
        {
            id: 'save',
            title: saveLabel,
            icon: 'square.and.arrow.down',
            hidden: !saveable,
        },
        { id: 'info', title: t('inbox.chat.info'), icon: 'info.circle' },
    ];
    const onMenu = (id: string) => {
        if (id === 'save' && saveable) ctx.onSave(saveable);
        else if (id === 'reply') ctx.onReply(m);
        else if (id === 'copy') ctx.onCopy(copy);
        else if (id === 'info') ctx.onInfo(m);
        else if (id === 'unreact') ctx.onReact(m, '');
        else if (id.startsWith('react:')) ctx.onReact(m, id.slice(6));
    };
    const a11y = [
        outbound ? t('inbox.chat.you') : ctx.contactName,
        bubble.quote ? `${t('inbox.chat.reply')}: ${bubble.quote.text}` : '',
        m.template
            ? (m.template.body?.text ?? m.template.name)
            : m.type === 'text'
              ? m.body
              : `${kindLabel(t, m.type)} ${m.body ?? ''}`,
        clockTime(at, intl),
        outbound ? t(`inbox.status.${m.status}` as MessageKey) : '',
    ]
        .filter(Boolean)
        .join(', ');

    return (
        <SwipeToReply
            enabled={replyable}
            onReply={() => ctx.onReply(m)}
            color={palette.meta}
        >
            <View
                style={{
                    flexDirection: 'row',
                    justifyContent: outbound ? 'flex-end' : 'flex-start',
                    paddingHorizontal: 12,
                    marginTop: bubble.first ? 8 : 2,
                    backgroundColor: highlighted
                        ? colors.primarySoft
                        : 'transparent',
                }}
            >
                <View
                    style={{
                        alignItems: outbound ? 'flex-end' : 'flex-start',
                        marginBottom: badge ? BADGE_OVERLAP + 2 : 0,
                    }}
                >
                    <ContextMenu items={menu} onSelect={onMenu}>
                        {({ onLongPress }) => (
                            <Pressable
                                testID="message-bubble"
                                accessible
                                accessibilityLabel={a11y}
                                accessibilityHint={
                                    replyable
                                        ? t('inbox.chat.bubbleHint')
                                        : undefined
                                }
                                accessibilityActions={[
                                    ...(replyable
                                        ? [
                                              {
                                                  name: 'reply',
                                                  label: t('inbox.chat.reply'),
                                              },
                                          ]
                                        : []),
                                    ...(copy
                                        ? [
                                              {
                                                  name: 'copy',
                                                  label: t('inbox.chat.copy'),
                                              },
                                          ]
                                        : []),
                                    ...(saveable
                                        ? [{ name: 'save', label: saveLabel }]
                                        : []),
                                    {
                                        name: 'info',
                                        label: t('inbox.chat.info'),
                                    },
                                ]}
                                onAccessibilityAction={(e) =>
                                    onMenu(e.nativeEvent.actionName)
                                }
                                onLongPress={onLongPress}
                                delayLongPress={300}
                            >
                                <Frame
                                    outbound={outbound}
                                    first={bubble.first}
                                    palette={palette}
                                    maxWidth={ctx.maxWidth}
                                    bare={content.bare}
                                    tight={content.tight}
                                >
                                    {ai ? (
                                        <View
                                            style={{
                                                flexDirection: 'row',
                                                alignItems: 'center',
                                                gap: 4,
                                                paddingHorizontal: content.tight
                                                    ? 5
                                                    : 0,
                                            }}
                                        >
                                            <Bot color={colors.ai} size={13} />
                                            <Text
                                                style={[
                                                    systemType.caption,
                                                    {
                                                        color: palette.meta,
                                                        fontWeight: '600',
                                                    },
                                                ]}
                                            >
                                                {t('inbox.list.ai')}
                                            </Text>
                                        </View>
                                    ) : null}
                                    {bubble.quote ? (
                                        <QuoteBlock
                                            quote={bubble.quote}
                                            palette={palette}
                                            contactName={ctx.contactName}
                                            onJump={ctx.onJump}
                                        />
                                    ) : null}
                                    {content.node}
                                    {m.status === 'failed' &&
                                    (m.error_title || m.error_code) ? (
                                        <Text
                                            style={[
                                                systemType.caption,
                                                { color: colors.danger },
                                            ]}
                                        >
                                            {m.error_title ?? m.error_code}
                                        </Text>
                                    ) : null}
                                    <View
                                        style={
                                            content.metaBelow
                                                ? { alignSelf: 'flex-end' }
                                                : {
                                                      position: 'absolute',
                                                      right: content.overlay
                                                          ? 9
                                                          : 8,
                                                      bottom: content.overlay
                                                          ? 8
                                                          : 4,
                                                  }
                                        }
                                    >
                                        <Meta
                                            at={at}
                                            status={m.status}
                                            outbound={outbound}
                                            palette={palette}
                                            overlay={content.overlay}
                                        />
                                    </View>
                                </Frame>
                            </Pressable>
                        )}
                    </ContextMenu>
                    {badge ? (
                        <ReactionPill
                            emojis={badge.emojis}
                            count={badge.count}
                            label={reactionsLabel(
                                t,
                                m.reactions,
                                ctx.contactName,
                                ctx.myId,
                            )}
                            palette={palette}
                            onPress={() => ctx.onReactions(m)}
                        />
                    ) : null}
                </View>
            </View>
        </SwipeToReply>
    );
});

/** How far the reaction badge hangs below the bubble. */
const BADGE_OVERLAP = 16;

/**
 * The reactions under a bubble, as in WhatsApp: a small pill overlapping
 * the bubble's bottom edge with both sides' emojis (the customer's first)
 * and the count when both reacted. A tap shows who reacted.
 */
function ReactionPill({
    emojis,
    count,
    label,
    palette,
    onPress,
}: {
    emojis: string[];
    count: number;
    label: string;
    palette: ChatPalette;
    onPress: () => void;
}) {
    const { t } = useI18n();
    return (
        <Pressable
            testID="reaction-badge"
            role="button"
            accessibilityLabel={label}
            accessibilityHint={t('inbox.chat.reactionsHint')}
            hitSlop={8}
            onPress={onPress}
            style={({ pressed }) => ({
                position: 'absolute',
                bottom: -BADGE_OVERLAP,
                left: 10,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 2,
                minHeight: 26,
                paddingHorizontal: 7,
                borderRadius: 13,
                borderWidth: 2,
                borderColor: palette.wallpaper,
                backgroundColor: palette.pill,
                opacity: pressed ? 0.7 : 1,
            })}
        >
            <Text
                maxFontSizeMultiplier={1.4}
                style={[systemType.footnote, { color: palette.onBubble }]}
            >
                {emojis.join('')}
            </Text>
            {count > 1 ? (
                <Text
                    maxFontSizeMultiplier={1.4}
                    style={[
                        systemType.caption,
                        {
                            color: palette.meta,
                            fontVariant: ['tabular-nums'],
                        },
                    ]}
                >
                    {count}
                </Text>
            ) : null}
        </Pressable>
    );
}

/** A message still in the outbox: shown at once, then sent; failed ones retry. */
export const OutboxBubble = memo(function OutboxBubble({
    item,
    bubble,
    ctx,
}: {
    item: OutboxItem;
    bubble: Bubble;
    ctx: BubbleContext;
}) {
    const { t, intl } = useI18n();
    const { colors } = useTheme();
    const online = useOnline();
    const failed = item.state === 'failed';
    const p = item.payload;
    const { palette } = ctx;
    const text = outboxSnippet(item);
    const Icon =
        p.type === 'media'
            ? p.media.kind === 'image'
                ? ImageIcon
                : p.media.kind === 'video'
                  ? Video
                  : p.media.kind === 'audio'
                    ? Mic
                    : FileText
            : null;
    const menu: MenuItem[] = [
        {
            id: 'retry',
            title: t('inbox.chat.retry'),
            icon: 'arrow.clockwise',
            hidden: !failed,
        },
        { id: 'copy', title: t('inbox.chat.copy'), icon: 'doc.on.doc' },
        {
            id: 'discard',
            title: t('inbox.chat.discard'),
            icon: 'trash',
            destructive: true,
        },
    ];
    const onMenu = (id: string) => {
        if (id === 'retry') ctx.onRetry(item);
        else if (id === 'discard') ctx.onDiscard(item);
        else if (id === 'copy') ctx.onCopy(text);
    };
    const state =
        item.state === 'sending'
            ? t('inbox.outbox.sending')
            : !online
              ? t('inbox.outbox.waiting')
              : failed
                ? item.blocked
                    ? t('inbox.outbox.tapToRetry')
                    : t('inbox.outbox.retrying')
                : t('inbox.outbox.sending');
    return (
        <View
            style={{
                flexDirection: 'row',
                justifyContent: 'flex-end',
                paddingHorizontal: 12,
                marginTop: bubble.first ? 8 : 2,
            }}
        >
            <ContextMenu items={menu} onSelect={onMenu}>
                {({ onLongPress }) => (
                    <Pressable
                        testID="outbox-bubble"
                        role="button"
                        accessibilityLabel={`${text}, ${state}`}
                        accessibilityHint={
                            failed ? t('inbox.chat.tapRetry') : undefined
                        }
                        onPress={failed ? () => ctx.onRetry(item) : undefined}
                        onLongPress={onLongPress}
                    >
                        <Frame
                            outbound
                            first={bubble.first}
                            palette={palette}
                            maxWidth={ctx.maxWidth}
                        >
                            {bubble.quote ? (
                                <QuoteBlock
                                    quote={bubble.quote}
                                    palette={palette}
                                    contactName={ctx.contactName}
                                />
                            ) : null}
                            <View
                                style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: 6,
                                }}
                            >
                                {Icon ? (
                                    <Icon color={palette.quoteBar} size={18} />
                                ) : null}
                                <Text
                                    style={[
                                        systemType.body,
                                        {
                                            color: palette.onBubble,
                                            flexShrink: 1,
                                        },
                                    ]}
                                >
                                    {text}
                                    <MetaSpacer
                                        time={clockTime(item.createdAt, intl)}
                                        ticks
                                        offline={!online}
                                    />
                                </Text>
                            </View>
                            {failed ? (
                                <Text
                                    style={[
                                        systemType.caption,
                                        {
                                            color: item.blocked
                                                ? colors.danger
                                                : palette.meta,
                                        },
                                    ]}
                                >
                                    {state}
                                </Text>
                            ) : null}
                            <View
                                style={{
                                    position: 'absolute',
                                    right: 8,
                                    bottom: 4,
                                }}
                            >
                                <Meta
                                    at={item.createdAt}
                                    outbound
                                    palette={palette}
                                    pending={failed ? 'failed' : 'sending'}
                                    offline={!online}
                                />
                            </View>
                        </Frame>
                    </Pressable>
                )}
            </ContextMenu>
        </View>
    );
});

/** The day line ("Today"), a pill that stays on top while scrolling. */
export function DayPill({
    label,
    palette,
}: {
    label: string;
    palette: ChatPalette;
}) {
    return (
        <View
            style={{ alignItems: 'center', paddingVertical: 6 }}
            pointerEvents="none"
        >
            <Text
                role="heading"
                maxFontSizeMultiplier={1.4}
                style={[
                    systemType.footnote,
                    {
                        color: palette.onPill,
                        backgroundColor: palette.pill,
                        paddingHorizontal: 12,
                        paddingVertical: 4,
                        borderRadius: 8,
                        overflow: 'hidden',
                        fontWeight: '500',
                    },
                ]}
            >
                {label}
            </Text>
        </View>
    );
}

/** "3 unread messages": where the person stopped reading. */
export function UnreadLine({
    count,
    palette,
}: {
    count: number;
    palette: ChatPalette;
}) {
    const { t } = useI18n();
    return (
        <View
            testID="unread-line"
            style={{
                marginVertical: 10,
                paddingVertical: 5,
                alignItems: 'center',
                backgroundColor: palette.quoteBg,
            }}
        >
            <Text
                style={[
                    systemType.footnote,
                    { color: palette.onPill, fontWeight: '600' },
                ]}
            >
                {t('inbox.chat.unread', { count })}
            </Text>
        </View>
    );
}

/** Assignment and status events, loose reactions: a centred system line. */
export function SystemLine({
    text,
    palette,
}: {
    text: string;
    palette: ChatPalette;
}) {
    return (
        <View
            style={{
                alignItems: 'center',
                marginVertical: 6,
                paddingHorizontal: 32,
            }}
        >
            <Text
                maxFontSizeMultiplier={1.4}
                style={[
                    systemType.caption,
                    {
                        color: palette.onPill,
                        backgroundColor: palette.pill,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 8,
                        overflow: 'hidden',
                        textAlign: 'center',
                    },
                ]}
            >
                {text}
            </Text>
        </View>
    );
}

export function EventLine({
    event,
    palette,
}: {
    event: Schemas['ConversationEvent'];
    palette: ChatPalette;
}) {
    const { t } = useI18n();
    return <SystemLine text={eventText(t, event)} palette={palette} />;
}

/**
 * A reaction whose message is not in the history (older than it): a
 * compact line. Reactions to stored messages are on their bubble.
 */
export function ReactionLine({
    m,
    contactName,
    palette,
}: {
    m: InboxMessage;
    contactName: string;
    palette: ChatPalette;
}) {
    const { t } = useI18n();
    return (
        <SystemLine
            text={looseReactionText(t, m, contactName)}
            palette={palette}
        />
    );
}

/** An internal note: only the team sees it, never the customer. */
export function NoteBubble({
    note,
    palette,
}: {
    note: Schemas['ConversationNote'];
    palette: ChatPalette;
}) {
    const { t, intl } = useI18n();
    const author =
        note.author?.name ??
        (note.author_type === 'ai'
            ? t('inbox.list.ai')
            : t('inbox.notes.system'));
    return (
        <View
            testID="note-card"
            style={{
                alignSelf: 'center',
                width: '88%',
                marginVertical: 8,
                padding: 10,
                borderRadius: 10,
                backgroundColor: palette.noteBg,
                borderLeftWidth: 3,
                borderLeftColor: palette.noteBorder,
                gap: 4,
            }}
        >
            <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
                <StickyNote color={palette.noteBorder} size={14} />
                <Text
                    numberOfLines={1}
                    style={[
                        systemType.caption,
                        { color: palette.meta, flex: 1, fontWeight: '600' },
                    ]}
                >
                    {t('inbox.notes.by', { name: author })}
                    {note.for_ai ? ` · ${t('inbox.notes.forAi')}` : ''}
                </Text>
                <Text style={[systemType.caption2, { color: palette.meta }]}>
                    {clockTime(note.created_at, intl)}
                </Text>
            </View>
            <WaText
                text={note.body}
                system
                selectable
                style={{ ...systemType.subhead, color: palette.onBubble }}
                linkColor={palette.link}
            />
        </View>
    );
}
