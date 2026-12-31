import {
    Bot,
    CloudOff,
    Copy,
    Download,
    FileText,
    Image as ImageIcon,
    Info,
    MapPin,
    Mic,
    Reply,
    RotateCw,
    Smartphone,
    StickyNote,
    Trash2,
    UserRound,
    Video,
} from 'lucide-react-native';
import {
    memo,
    useMemo,
    useRef,
    useState,
    type ComponentRef,
    type ReactNode,
} from 'react';
import {
    Linking,
    Platform,
    Pressable,
    Text,
    useWindowDimensions,
    View,
} from 'react-native';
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
import { deliveryError } from '@/features/campaigns/failures';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import type { OutboxItem } from '@/outbox/outbox';
import { avatarColor } from '@/ui/avatar';
import { useOnline } from '@/ui/error-boundary';
import { systemType } from '@/ui/kit';
import type { Workspace } from '@/workspace/workspaces';

import {
    clockTime,
    eventText,
    kindLabel,
    ticks,
    unsupportedKind,
    unsupportedText,
} from '../format';
import {
    AudioMedia,
    DocumentMedia,
    ImageMedia,
    VideoMedia,
    conversationMediaUrl,
    libraryAssetUrl,
    type Headers,
    type SaveFile,
} from '../media';
import { snapshotView, TemplateMessage } from '../template-view';
import { WaText } from '../wa-text';
import { canCorrect } from './auto-reply';
import { HOLD_MS, type Rect } from './hold-logic';
import type { HoldAction, HoldRequest } from './hold-menu';
import { LinkCard } from './link-card';
import { expand, isLong, SHOWN_LINES, wasExpanded } from './long-text';
import { metaSpacer } from './meta-logic';
import type { ChatPalette } from './palette';
import {
    looseReactionText,
    ownReaction,
    reactionBadge,
    reactionsLabel,
} from './reactions';
import { saveableOf, type Saveable } from './save-logic';
import { REPLY_SWIPE, replyDrag, replyTriggered } from './swipe-logic';
import {
    connectedAuthor,
    fromPhone,
    isEdited,
    outboxSnippet,
    type Bubble,
    type Quote,
} from './thread';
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
    /** The long-press menu: it opens, and the same finger goes on over it. */
    hold: {
        open: (request: HoldRequest) => void;
        move: (x: number, y: number) => void;
        release: (x: number, y: number) => void;
    };
    /** Picks an emoji in the menu ('' removes the reaction). */
    onReact: (m: InboxMessage, emoji: string) => void;
    /** Opens the emojis beyond the six. */
    onMoreReactions: (m: InboxMessage) => void;
    /** Opens who reacted (a tap on the badge). */
    onReactions: (m: InboxMessage) => void;
    onInfo: (m: InboxMessage) => void;
    /** Set while automatic replies are recognised and the member may correct. */
    onAutoReply?: (m: InboxMessage, automatic: boolean) => void;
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
    edited,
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
    edited?: boolean;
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
                {edited ? `${t('inbox.chat.edited')} · ` : ''}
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
 * A message's gestures, as on WhatsApp: hold it for the menu (the same
 * finger can slide on to a choice), swipe it right to reply. Both are pans
 * that give way to the thread's scroll: the hold fails when the finger
 * moves first, the swipe demands a clear move to the right (`REPLY_SWIPE`).
 * A screen reader opens the menu from the message's actions instead.
 */
function BubbleGestures({
    onReply,
    hold,
    onHold,
    color,
    children,
}: {
    /** Without it the message cannot be answered. */
    onReply?: () => void;
    hold: BubbleContext['hold'];
    onHold?: () => void;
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
    const gesture = useMemo(() => {
        const press = Gesture.Pan()
            .enabled(Boolean(onHold))
            .activateAfterLongPress(HOLD_MS)
            .onStart((e) => {
                haptics.tap();
                onHold?.();
                hold.move(e.absoluteX, e.absoluteY);
            })
            .onUpdate((e) => hold.move(e.absoluteX, e.absoluteY))
            .onEnd((e) => hold.release(e.absoluteX, e.absoluteY))
            .runOnJS(true);
        const swipe = Gesture.Pan()
            .enabled(Boolean(onReply))
            .activeOffsetX(REPLY_SWIPE.activeOffsetX)
            .failOffsetY(REPLY_SWIPE.failOffsetY)
            .onUpdate((e) => {
                drag.set(replyDrag(e.translationX));
                const on = replyTriggered(e.translationX);
                if (on && !armed.get()) haptics.selection();
                armed.set(on);
            })
            .onEnd((e) => {
                if (replyTriggered(e.translationX)) onReply?.();
            })
            .onFinalize(() => {
                armed.set(false);
                drag.set(withSpring(0, { damping: 20, stiffness: 260 }));
            })
            .runOnJS(true);
        return Gesture.Race(press, swipe);
    }, [drag, armed, haptics, hold, onHold, onReply]);
    const moved = useAnimatedStyle(() => ({
        transform: [{ translateX: drag.value }],
    }));
    return (
        <GestureDetector gesture={gesture}>
            <View>
                {onReply ? (
                    <ReplyAction progress={progress} color={color} />
                ) : null}
                <Animated.View style={moved}>{children}</Animated.View>
            </View>
        </GestureDetector>
    );
}

/** Where a message is on the screen, for the menu that lifts it. */
function useWhere() {
    const ref = useRef<ComponentRef<typeof View>>(null);
    const measure = (then: (rect?: Rect) => void) => {
        const node = ref.current;
        if (!node) return then();
        node.measureInWindow((x, y, width, height) =>
            then(width && height ? { x, y, width, height } : undefined),
        );
    };
    return { ref, measure };
}

/**
 * A message's text. A very long one shows its beginning and "read more"
 * (`long-text.ts`); once opened it stays open.
 */
function BubbleText({
    id,
    text,
    ctx,
    width,
    spacer,
}: {
    id: string;
    text: string;
    ctx: BubbleContext;
    width: number;
    spacer: ReactNode;
}) {
    const { t } = useI18n();
    const { palette } = ctx;
    const { fontScale } = useWindowDimensions();
    const [open, setOpen] = useState(() => wasExpanded(id));
    const size = (systemType.body.fontSize ?? 17) * fontScale;
    const cut = !open && isLong(text, width, size);
    return (
        <View>
            <WaText
                text={text}
                system
                selectable={false}
                numberOfLines={cut ? SHOWN_LINES : undefined}
                style={{ ...systemType.body, color: palette.onBubble }}
                linkColor={palette.link}
                codeBackground={palette.quoteBg}
                trailing={cut ? null : spacer}
            />
            {cut ? (
                <Text
                    testID="read-more"
                    role="button"
                    accessibilityLabel={t('inbox.chat.readMore')}
                    onPress={() => {
                        expand(id);
                        setOpen(true);
                    }}
                    style={[
                        systemType.body,
                        {
                            color: palette.link,
                            fontWeight: '600',
                            paddingTop: 4,
                        },
                    ]}
                >
                    {t('inbox.chat.readMore')}
                    {spacer}
                </Text>
            ) : null}
        </View>
    );
}

/** A file that is not here (yet): its kind, and why when it matters. */
function MissingMedia({
    type,
    note,
    width,
    palette,
}: {
    type: string;
    note?: string;
    width: number;
    palette: ChatPalette;
}) {
    const { t } = useI18n();
    const Icon =
        type === 'video'
            ? Video
            : type === 'audio'
              ? Mic
              : type === 'document'
                ? FileText
                : ImageIcon;
    const tall = type === 'image' || type === 'video';
    return (
        <View
            testID="missing-media"
            style={{
                width,
                minHeight: tall ? Math.round(width * 0.5) : 52,
                borderRadius: 9,
                padding: 10,
                gap: 6,
                flexDirection: tall ? 'column' : 'row',
                alignItems: 'center',
                justifyContent: tall ? 'center' : 'flex-start',
                backgroundColor: palette.quoteBg,
            }}
        >
            <Icon color={palette.meta} size={tall ? 28 : 20} />
            <Text
                style={[
                    systemType.footnote,
                    {
                        color: palette.meta,
                        textAlign: tall ? 'center' : 'left',
                        flexShrink: 1,
                    },
                ]}
            >
                {note ?? kindLabel(t, type)}
            </Text>
        </View>
    );
}

const MEDIA_TYPES = new Set(['image', 'video', 'audio', 'document', 'sticker']);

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
    const inner = Math.min(ctx.maxWidth - 6, 300);
    const clock = clockTime(m.occurred_at || m.created_at, intl);
    const time = isEdited(m) ? `${t('inbox.chat.edited')} · ${clock}` : clock;
    const spacer = (fontSize?: number) => (
        <MetaSpacer time={time} ticks={outbound} fontSize={fontSize} />
    );
    const text = (body: string, width = ctx.maxWidth - 16) => (
        <BubbleText
            key={m.id}
            id={m.id}
            text={body}
            ctx={ctx}
            width={width}
            spacer={spacer()}
        />
    );
    const saveable = saveableOf(m, ctx.ws, ctx.conversationId);
    const onSave = saveable ? () => ctx.saveQuietly(saveable) : undefined;
    // Deleted on WhatsApp: only that is said, whatever is still stored.
    if (m.revoked_at)
        return {
            node: (
                <Text
                    style={[
                        systemType.subhead,
                        { color: palette.meta, fontStyle: 'italic' },
                    ]}
                >
                    {t('inbox.chat.revoked')}
                    {spacer(systemType.subhead.fontSize)}
                </Text>
            ),
        };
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
                                <View
                                    style={{
                                        width: inner,
                                        paddingHorizontal: 5,
                                    }}
                                >
                                    {text(caption, inner - 10)}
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
                                <View
                                    style={{
                                        width: inner,
                                        paddingHorizontal: 5,
                                    }}
                                >
                                    {text(caption, inner - 10)}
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
    // Not stored here (yet): what was written with it still shows.
    if (media || MEDIA_TYPES.has(m.type))
        return {
            node: (
                <>
                    <MissingMedia
                        type={m.type}
                        note={
                            media
                                ? media.status === 'failed'
                                    ? t('inbox.media.failed')
                                    : t('inbox.media.unavailable')
                                : undefined
                        }
                        width={inner}
                        palette={palette}
                    />
                    {caption ? (
                        <View style={{ width: inner, paddingHorizontal: 5 }}>
                            {text(caption, inner - 10)}
                        </View>
                    ) : null}
                </>
            ),
            tight: true,
            metaBelow: !caption,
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
        return {
            node: (
                <>
                    {m.link_preview ? (
                        <LinkCard
                            preview={m.link_preview}
                            ws={ctx.ws}
                            conversationId={ctx.conversationId}
                            headers={ctx.headers}
                            palette={palette}
                            width={Math.min(ctx.maxWidth - 16, 300)}
                        />
                    ) : null}
                    {text(m.body || kindLabel(t, m.type))}
                </>
            ),
        };
    const unsupported = unsupportedKind(m);
    return {
        node: (
            <Text
                style={[
                    systemType.subhead,
                    { color: palette.meta, fontStyle: 'italic' },
                ]}
            >
                {m.placeholder
                    ? t('inbox.chat.viewInApp')
                    : unsupported
                      ? unsupportedText(t, unsupported)
                      : `${kindLabel(t, m.type)} · ${t('inbox.chat.unsupported')}`}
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

/** The bubble itself: who, the quote, the content, the time and ticks. */
function MessageBody({
    m,
    bubble,
    ctx,
}: {
    m: InboxMessage;
    bubble: Bubble;
    ctx: BubbleContext;
}) {
    const { t } = useI18n();
    const { colors } = useTheme();
    const outbound = m.direction === 'outbound';
    const content = useContent(m, ctx);
    const { palette } = ctx;
    const ai = m.sent_by === 'ai' || m.source === 'ai';
    const automatic = Boolean(m.auto_reply?.automatic) && !m.revoked_at;
    const connected = m.revoked_at ? '' : connectedAuthor(t, m);
    const who = automatic
        ? t('inbox.autoReply.label')
        : ai
          ? t('inbox.list.ai')
          : fromPhone(m)
            ? t('inbox.chat.fromPhone')
            : connected;
    return (
        <Frame
            outbound={outbound}
            first={bubble.first}
            palette={palette}
            maxWidth={ctx.maxWidth}
            bare={content.bare}
            tight={content.tight}
        >
            {who ? (
                <Pressable
                    testID={
                        automatic
                            ? 'auto-reply-label'
                            : ai
                              ? undefined
                              : connected
                                ? 'connected-author'
                                : 'from-phone'
                    }
                    // Why it is labelled; the menu's "info" for screen readers.
                    disabled={!automatic}
                    hitSlop={8}
                    onPress={() => ctx.onInfo(m)}
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        paddingHorizontal: content.tight ? 5 : 0,
                    }}
                >
                    {automatic ? (
                        <Bot color={palette.meta} size={13} />
                    ) : ai ? (
                        <Bot color={colors.ai} size={13} />
                    ) : connected ? null : (
                        <Smartphone color={palette.meta} size={13} />
                    )}
                    <Text
                        style={[
                            systemType.caption,
                            { color: palette.meta, fontWeight: '600' },
                        ]}
                    >
                        {who}
                    </Text>
                </Pressable>
            ) : null}
            {bubble.quote && !m.revoked_at ? (
                <QuoteBlock
                    quote={bubble.quote}
                    palette={palette}
                    contactName={ctx.contactName}
                    onJump={ctx.onJump}
                />
            ) : null}
            {content.node}
            {m.status === 'failed' && (m.error_title || m.error_code) ? (
                <Text style={[systemType.caption, { color: colors.danger }]}>
                    {deliveryError(t, m.error_code, m.error_title)}
                </Text>
            ) : null}
            <View
                style={
                    content.metaBelow
                        ? { alignSelf: 'flex-end' }
                        : {
                              position: 'absolute',
                              right: content.overlay ? 9 : 8,
                              bottom: content.overlay ? 8 : 4,
                          }
                }
            >
                <Meta
                    at={m.occurred_at || m.created_at}
                    status={m.status}
                    outbound={outbound}
                    palette={palette}
                    overlay={content.overlay}
                    edited={isEdited(m)}
                />
            </View>
        </Frame>
    );
}

/** A WhatsApp message with its gestures, its menu and its reactions. */
export const MessageBubble = memo(function MessageBubble({
    m,
    bubble,
    ctx,
    highlighted,
    lifted,
}: {
    m: InboxMessage;
    bubble: Bubble;
    ctx: BubbleContext;
    highlighted?: boolean;
    /** Its copy is in the long-press menu. */
    lifted?: boolean;
}) {
    const { t, intl } = useI18n();
    const { colors } = useTheme();
    const { ref, measure } = useWhere();
    const outbound = m.direction === 'outbound';
    const { palette } = ctx;
    const deleted = Boolean(m.revoked_at);
    const copy = deleted ? '' : copyText(m);
    const replyable = ctx.canReply && Boolean(m.wamid) && !deleted;
    const badge = reactionBadge(m.reactions);
    const reactable = ctx.canReact && Boolean(m.wamid) && !deleted;
    const saveable = deleted
        ? undefined
        : saveableOf(m, ctx.ws, ctx.conversationId);
    // Only what WhatsApp lets a business do: there is no delete, edit or
    // forward in its Cloud API.
    const actions: HoldAction[] = [];
    if (replyable)
        actions.push({
            id: 'reply',
            label: t('inbox.chat.reply'),
            icon: Reply,
            onPress: () => ctx.onReply(m),
        });
    if (copy)
        actions.push({
            id: 'copy',
            label: t('inbox.chat.copy'),
            icon: Copy,
            onPress: () => ctx.onCopy(copy),
        });
    if (saveable)
        actions.push({
            id: 'save',
            label:
                saveable.kind === 'document'
                    ? t('inbox.save.document')
                    : t('inbox.save.toGallery'),
            icon: Download,
            onPress: () => ctx.onSave(saveable),
        });
    const automatic = Boolean(m.auto_reply?.automatic) && !deleted;
    const onAutoReply = ctx.onAutoReply;
    if (onAutoReply && canCorrect(m))
        actions.push({
            id: 'auto-reply',
            label: automatic
                ? t('inbox.autoReply.markReal')
                : t('inbox.autoReply.markAutomatic'),
            icon: automatic ? UserRound : Bot,
            onPress: () => onAutoReply(m, !automatic),
        });
    actions.push({
        id: 'info',
        label: t('inbox.chat.info'),
        icon: Info,
        onPress: () => ctx.onInfo(m),
    });
    const body = <MessageBody m={m} bubble={bubble} ctx={ctx} />;
    const openMenu = (rect?: Rect) =>
        ctx.hold.open({
            key: m.id,
            rect,
            outbound,
            copy: body,
            actions,
            reactions: reactable
                ? {
                      mine: ownReaction(m.reactions),
                      onPick: (emoji) => ctx.onReact(m, emoji),
                      onMore: () => ctx.onMoreReactions(m),
                  }
                : undefined,
        });
    const unsupported = unsupportedKind(m);
    const a11y = [
        outbound ? t('inbox.chat.you') : ctx.contactName,
        automatic ? t('inbox.autoReply.label') : '',
        bubble.quote ? `${t('inbox.chat.reply')}: ${bubble.quote.text}` : '',
        fromPhone(m) ? t('inbox.chat.fromPhone') : '',
        deleted
            ? t('inbox.chat.revoked')
            : m.template
              ? (m.template.body?.text ?? m.template.name)
              : m.type === 'text'
                ? m.body
                : m.placeholder && !m.body
                  ? t('inbox.chat.viewInApp')
                  : unsupported && !m.body
                    ? unsupportedText(t, unsupported)
                    : `${kindLabel(t, m.type)} ${m.body ?? ''}`,
        isEdited(m) ? t('inbox.chat.edited') : '',
        clockTime(m.occurred_at || m.created_at, intl),
        outbound ? t(`inbox.status.${m.status}` as MessageKey) : '',
    ]
        .filter(Boolean)
        .join(', ');

    return (
        <BubbleGestures
            onReply={replyable ? () => ctx.onReply(m) : undefined}
            hold={ctx.hold}
            onHold={() => measure(openMenu)}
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
                    opacity: lifted ? 0 : 1,
                }}
            >
                <View
                    style={{
                        alignItems: outbound ? 'flex-end' : 'flex-start',
                        marginBottom: badge ? BADGE_OVERLAP + 2 : 0,
                    }}
                >
                    <View
                        ref={ref}
                        collapsable={false}
                        testID="message-bubble"
                        accessible
                        accessibilityLabel={a11y}
                        accessibilityHint={t('inbox.chat.bubbleHint')}
                        accessibilityActions={[
                            { name: 'menu', label: t('inbox.chat.actions') },
                            ...actions.map((a) => ({
                                name: a.id,
                                label: a.label,
                            })),
                        ]}
                        onAccessibilityAction={(e) => {
                            const name = e.nativeEvent.actionName;
                            if (name === 'menu') openMenu();
                            else actions.find((a) => a.id === name)?.onPress();
                        }}
                    >
                        {body}
                    </View>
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
        </BubbleGestures>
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

/** The picture of a message on its way: the phone's file or the library's. */
function outboxPicture(
    item: OutboxItem,
    ctx: BubbleContext,
): { uri: string; caption: string } | null {
    const p = item.payload;
    if (p.type === 'media' && p.media.kind === 'image')
        return { uri: p.media.uri, caption: p.media.caption?.trim() ?? '' };
    if (p.type !== 'raw' || p.body.type !== 'image') return null;
    const media = p.body.media as
        { asset_id?: unknown; caption?: unknown } | undefined;
    if (typeof media?.asset_id !== 'string') return null;
    return {
        uri: libraryAssetUrl(ctx.ws, media.asset_id),
        caption: typeof media.caption === 'string' ? media.caption.trim() : '',
    };
}

/** A message still in the outbox: shown at once, then sent; failed ones retry. */
export const OutboxBubble = memo(function OutboxBubble({
    item,
    bubble,
    ctx,
    lifted,
}: {
    item: OutboxItem;
    bubble: Bubble;
    ctx: BubbleContext;
    lifted?: boolean;
}) {
    const { t, intl } = useI18n();
    const { colors } = useTheme();
    const online = useOnline();
    const { ref, measure } = useWhere();
    const failed = item.state === 'failed';
    const p = item.payload;
    const { palette } = ctx;
    const picture = outboxPicture(item, ctx);
    const text = picture ? picture.caption : outboxSnippet(item);
    const label = text || kindLabel(t, 'image');
    const inner = Math.min(ctx.maxWidth - 6, 300);
    const Icon =
        p.type === 'media' && !picture
            ? p.media.kind === 'video'
                ? Video
                : p.media.kind === 'audio'
                  ? Mic
                  : FileText
            : null;
    const actions: HoldAction[] = [];
    if (failed)
        actions.push({
            id: 'retry',
            label: t('inbox.chat.retry'),
            icon: RotateCw,
            onPress: () => ctx.onRetry(item),
        });
    if (text)
        actions.push({
            id: 'copy',
            label: t('inbox.chat.copy'),
            icon: Copy,
            onPress: () => ctx.onCopy(text),
        });
    actions.push({
        id: 'discard',
        label: t('inbox.chat.discard'),
        icon: Trash2,
        destructive: true,
        onPress: () => ctx.onDiscard(item),
    });
    const state =
        item.state === 'sending'
            ? t('inbox.outbox.sending')
            : !online
              ? t('inbox.outbox.waiting')
              : failed
                ? item.blocked
                    ? t(
                          item.error?.code === 'CONVERSATION_ADVANCED'
                              ? 'inbox.outbox.advanced'
                              : 'inbox.outbox.tapToRetry',
                      )
                    : t('inbox.outbox.retrying')
                : t('inbox.outbox.sending');
    const overlay = Boolean(picture) && !text && !failed;
    const body = (
        <Frame
            outbound
            first={bubble.first}
            palette={palette}
            maxWidth={ctx.maxWidth}
            tight={Boolean(picture)}
        >
            {bubble.quote ? (
                <QuoteBlock
                    quote={bubble.quote}
                    palette={palette}
                    contactName={ctx.contactName}
                />
            ) : null}
            {picture ? (
                <ImageMedia
                    uri={picture.uri}
                    ws={ctx.ws}
                    headers={ctx.headers}
                    label={label}
                    width={inner}
                    radius={9}
                />
            ) : null}
            {text ? (
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        paddingHorizontal: picture ? 5 : 0,
                    }}
                >
                    {Icon ? <Icon color={palette.quoteBar} size={18} /> : null}
                    <View style={{ flexShrink: 1 }}>
                        <BubbleText
                            key={item.id}
                            id={item.id}
                            text={text}
                            ctx={ctx}
                            width={ctx.maxWidth - 16}
                            spacer={
                                <MetaSpacer
                                    time={clockTime(item.createdAt, intl)}
                                    ticks
                                    offline={!online}
                                />
                            }
                        />
                    </View>
                </View>
            ) : null}
            {failed ? (
                <Text
                    style={[
                        systemType.caption,
                        {
                            color: item.blocked ? colors.danger : palette.meta,
                            paddingHorizontal: picture ? 5 : 0,
                            paddingBottom: text ? 0 : 18,
                        },
                    ]}
                >
                    {state}
                </Text>
            ) : null}
            <View
                style={{
                    position: 'absolute',
                    right: overlay ? 9 : 8,
                    bottom: overlay ? 8 : 4,
                }}
            >
                <Meta
                    at={item.createdAt}
                    outbound
                    palette={palette}
                    overlay={overlay}
                    pending={failed ? 'failed' : 'sending'}
                    offline={!online}
                />
            </View>
        </Frame>
    );
    const openMenu = (rect?: Rect) =>
        ctx.hold.open({
            key: item.id,
            rect,
            outbound: true,
            copy: body,
            actions,
        });
    return (
        <BubbleGestures
            hold={ctx.hold}
            onHold={() => measure(openMenu)}
            color={palette.meta}
        >
            <View
                style={{
                    flexDirection: 'row',
                    justifyContent: 'flex-end',
                    paddingHorizontal: 12,
                    marginTop: bubble.first ? 8 : 2,
                    opacity: lifted ? 0 : 1,
                }}
            >
                <View ref={ref} collapsable={false}>
                    <Pressable
                        testID="outbox-bubble"
                        role="button"
                        accessibilityLabel={`${label}, ${state}`}
                        accessibilityHint={
                            failed ? t('inbox.chat.tapRetry') : undefined
                        }
                        accessibilityActions={actions.map((a) => ({
                            name: a.id,
                            label: a.label,
                        }))}
                        onAccessibilityAction={(e) =>
                            actions
                                .find((a) => a.id === e.nativeEvent.actionName)
                                ?.onPress()
                        }
                        onPress={failed ? () => ctx.onRetry(item) : undefined}
                    >
                        {body}
                    </Pressable>
                </View>
            </View>
        </BubbleGestures>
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
    testID,
}: {
    text: string;
    palette: ChatPalette;
    testID?: string;
}) {
    return (
        <View
            testID={testID}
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

/**
 * Something the customer did to a message: deleted, edited or pinned it, or
 * voted in a poll. WhatsApp does not say which message, so this is a line with
 * the time, not a bubble: nothing to answer, react to or copy. Tapping a
 * deletion explains why the message is not marked.
 */
export function CustomerNoticeLine({
    m,
    palette,
    onPress,
}: {
    m: InboxMessage;
    palette: ChatPalette;
    onPress: () => void;
}) {
    const { t, intl } = useI18n();
    const kind = unsupportedKind(m) ?? 'other';
    const text = `${unsupportedText(t, kind)} · ${clockTime(
        m.occurred_at || m.created_at,
        intl,
    )}`;
    const line = <SystemLine text={text} palette={palette} />;
    if (kind !== 'revoke')
        return <View testID={`customer-notice-${m.id}`}>{line}</View>;
    return (
        <Pressable
            testID={`customer-notice-${m.id}`}
            accessibilityRole="button"
            accessibilityLabel={text}
            accessibilityHint={t('inbox.chat.customer.revokeHint')}
            hitSlop={6}
            onPress={onPress}
        >
            {line}
        </Pressable>
    );
}

/** An internal note: only the team sees it, never the customer. */
export const NoteBubble = memo(function NoteBubble({
    note,
    ctx,
    lifted,
}: {
    note: Schemas['ConversationNote'];
    ctx: BubbleContext;
    lifted?: boolean;
}) {
    const { t, intl } = useI18n();
    const { ref, measure } = useWhere();
    const { palette } = ctx;
    const author =
        note.author?.name ??
        (note.author_type === 'ai'
            ? t('inbox.list.ai')
            : t('inbox.notes.system'));
    const copy = () => ctx.onCopy(note.body);
    const body = (
        <View
            style={{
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
                selectable={false}
                style={{ ...systemType.subhead, color: palette.onBubble }}
                linkColor={palette.link}
            />
        </View>
    );
    const open = (rect?: Rect) =>
        ctx.hold.open({
            key: note.id,
            rect,
            outbound: false,
            copy: <View style={{ width: rect?.width ?? 240 }}>{body}</View>,
            actions: [
                {
                    id: 'copy',
                    label: t('inbox.chat.copy'),
                    icon: Copy,
                    onPress: copy,
                },
            ],
        });
    return (
        <BubbleGestures
            hold={ctx.hold}
            onHold={() => measure(open)}
            color={palette.meta}
        >
            <View
                ref={ref}
                collapsable={false}
                testID="note-card"
                accessibilityActions={[
                    { name: 'copy', label: t('inbox.chat.copy') },
                ]}
                onAccessibilityAction={copy}
                style={{
                    alignSelf: 'center',
                    width: '88%',
                    marginVertical: 8,
                    opacity: lifted ? 0 : 1,
                }}
            >
                {body}
            </View>
        </BubbleGestures>
    );
});
