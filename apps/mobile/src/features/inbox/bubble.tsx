import {
    AlertCircle,
    Bot,
    Check,
    CheckCheck,
    Clock,
    CloudOff,
    FileText,
    Image as ImageIcon,
    Music,
    RotateCw,
    StickyNote,
    Video,
} from 'lucide-react-native';
import { memo } from 'react';
import { ActionSheetIOS, Alert, Platform, View } from 'react-native';

import type { Schemas } from '@/api/client';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import type { OutboxItem } from '@/outbox/outbox';
import { PressableScale, Text, useOnline } from '@/ui';
import type { Workspace } from '@/workspace/workspaces';

import { clockTime, eventText, kindLabel, ticks } from './format';
import {
    AudioMedia,
    DocumentMedia,
    ImageMedia,
    VideoMedia,
    conversationMediaUrl,
    type Headers,
} from './media';
import { snapshotView, TemplateMessage } from './template-view';
import { WaText } from './wa-text';

type InboxMessage = Schemas['InboxMessage'];

function Ticks({ status }: { status: InboxMessage['status'] }) {
    const { colors } = useTheme();
    const { t } = useI18n();
    const kind = ticks(status);
    const label = t(`inbox.status.${status}` as MessageKey);
    const common = { size: 14, accessibilityLabel: label } as const;
    switch (kind) {
        case 'clock':
            return <Clock color={colors.textMuted} {...common} />;
        case 'one':
            return <Check color={colors.textMuted} {...common} />;
        case 'two':
            return <CheckCheck color={colors.textMuted} {...common} />;
        case 'read':
            return <CheckCheck color={colors.primary} {...common} />;
        case 'failed':
            return <AlertCircle color={colors.danger} {...common} />;
        default:
            return null;
    }
}

function Frame({
    outbound,
    children,
    testID,
    accessibilityLabel,
}: {
    outbound: boolean;
    children: React.ReactNode;
    testID?: string;
    accessibilityLabel?: string;
}) {
    const { colors, radius, spacing } = useTheme();
    return (
        <View
            testID={testID}
            accessible={Boolean(accessibilityLabel)}
            accessibilityLabel={accessibilityLabel}
            style={{
                alignSelf: outbound ? 'flex-end' : 'flex-start',
                maxWidth: '86%',
                marginVertical: 2,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.sm,
                borderRadius: radius.xl,
                borderBottomRightRadius: outbound ? radius.sm : radius.xl,
                borderBottomLeftRadius: outbound ? radius.xl : radius.sm,
                backgroundColor: outbound ? colors.primarySoft : colors.surface,
                borderWidth: outbound ? 0 : 1,
                borderColor: colors.border,
                gap: spacing.xs,
            }}
        >
            {children}
        </View>
    );
}

function Body({
    m,
    ws,
    conversationId,
    headers,
}: {
    m: InboxMessage;
    ws: Workspace;
    conversationId: string;
    headers?: Headers;
}) {
    const { t, intl } = useI18n();
    if (m.template)
        return (
            <TemplateMessage
                v={snapshotView(ws, conversationId, m.template)}
                ws={ws}
                headers={headers}
            />
        );
    const media = m.media;
    const caption = m.body && m.type !== 'text' ? m.body : '';
    let content: React.ReactNode = null;
    if (media && media.status === 'stored') {
        const uri = conversationMediaUrl(ws, conversationId, media.id);
        switch (m.type) {
            case 'image':
            case 'sticker':
                content = (
                    <ImageMedia
                        uri={uri}
                        ws={ws}
                        headers={headers}
                        label={caption || kindLabel(t, m.type)}
                        width={m.type === 'sticker' ? 140 : 240}
                    />
                );
                break;
            case 'video':
                content = (
                    <VideoMedia
                        uri={uri}
                        ws={ws}
                        headers={headers}
                        label={media.filename || kindLabel(t, 'video')}
                    />
                );
                break;
            case 'audio':
                content = <AudioMedia uri={uri} ws={ws} headers={headers} />;
                break;
            default:
                content = (
                    <DocumentMedia
                        uri={uri}
                        ws={ws}
                        headers={headers}
                        filename={media.filename || kindLabel(t, 'document')}
                        mimeType={media.mime_type}
                        size={media.size_bytes}
                        intl={intl}
                    />
                );
        }
    } else if (media) {
        content = (
            <Text variant="caption" color="textMuted">
                {media.status === 'failed'
                    ? t('inbox.media.failed')
                    : t('inbox.media.unavailable')}
            </Text>
        );
    }
    if (m.type === 'text')
        return <WaText text={m.body || kindLabel(t, m.type)} />;
    return (
        <>
            {content ?? (
                <Text color="textMuted" style={{ fontStyle: 'italic' }}>
                    [{kindLabel(t, m.type)}]
                </Text>
            )}
            {caption && m.type !== 'audio' ? <WaText text={caption} /> : null}
        </>
    );
}

/** A WhatsApp message in the thread. */
export const MessageBubble = memo(function MessageBubble({
    m,
    ws,
    conversationId,
    headers,
}: {
    m: InboxMessage;
    ws: Workspace;
    conversationId: string;
    headers?: Headers;
}) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const outbound = m.direction === 'outbound';
    return (
        <Frame outbound={outbound} testID="message-bubble">
            {m.sent_by === 'ai' || m.source === 'ai' ? (
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                    }}
                >
                    <Bot color={colors.textMuted} size={12} />
                    <Text variant="caption" color="textMuted">
                        {t('inbox.list.ai')}
                    </Text>
                </View>
            ) : null}
            <Body
                m={m}
                ws={ws}
                conversationId={conversationId}
                headers={headers}
            />
            {m.status === 'failed' && (m.error_title || m.error_code) ? (
                <Text variant="caption" color="danger">
                    {m.error_title ?? m.error_code}
                </Text>
            ) : null}
            <View
                style={{
                    flexDirection: 'row',
                    alignSelf: 'flex-end',
                    alignItems: 'center',
                    gap: spacing.xs,
                }}
            >
                <Text variant="caption" color="textMuted">
                    {clockTime(m.occurred_at || m.created_at, intl)}
                </Text>
                {outbound ? <Ticks status={m.status} /> : null}
            </View>
        </Frame>
    );
});

/** A message still in the outbox, with its state and retry. */
export function OutboxBubble({
    item,
    onRetry,
    onDiscard,
}: {
    item: OutboxItem;
    onRetry: () => void;
    onDiscard: () => void;
}) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const online = useOnline();
    const failed = item.state === 'failed';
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
    const p = item.payload;
    const ask = () => {
        const options = [t('inbox.outbox.retry'), t('inbox.outbox.discard')];
        if (Platform.OS === 'ios')
            ActionSheetIOS.showActionSheetWithOptions(
                {
                    title: t('inbox.outbox.actions'),
                    options: [...options, t('common.cancel')],
                    destructiveButtonIndex: 1,
                    cancelButtonIndex: 2,
                },
                (i) => (i === 0 ? onRetry() : i === 1 ? onDiscard() : null),
            );
        else
            Alert.alert(t('inbox.outbox.actions'), item.error?.message, [
                { text: t('common.cancel'), style: 'cancel' },
                { text: options[1]!, style: 'destructive', onPress: onDiscard },
                { text: options[0]!, onPress: onRetry },
            ]);
    };
    const Icon =
        p.type === 'media'
            ? p.media.kind === 'image'
                ? ImageIcon
                : p.media.kind === 'video'
                  ? Video
                  : p.media.kind === 'audio'
                    ? Music
                    : FileText
            : null;
    return (
        <PressableScale
            testID="outbox-bubble"
            role="button"
            accessibilityLabel={`${state}`}
            accessibilityHint={failed ? t('inbox.outbox.retry') : undefined}
            disabled={!failed && online}
            onPress={ask}
            pressedScale={0.99}
            style={{ alignSelf: 'flex-end', maxWidth: '86%' }}
        >
            <Frame outbound>
                {p.type === 'text' ? (
                    <WaText text={p.body} />
                ) : p.type === 'template' || p.type === 'raw' ? (
                    <Text>{p.preview}</Text>
                ) : (
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.sm,
                        }}
                    >
                        {Icon ? (
                            <Icon color={colors.primary} size={18} />
                        ) : null}
                        <Text numberOfLines={1} style={{ flexShrink: 1 }}>
                            {p.media.caption || p.media.filename}
                        </Text>
                    </View>
                )}
                <View
                    style={{
                        flexDirection: 'row',
                        alignSelf: 'flex-end',
                        alignItems: 'center',
                        gap: spacing.xs,
                    }}
                >
                    <Text
                        variant="caption"
                        color={failed && item.blocked ? 'danger' : 'textMuted'}
                    >
                        {state} · {clockTime(item.createdAt, intl)}
                    </Text>
                    {!online ? (
                        <CloudOff color={colors.textMuted} size={13} />
                    ) : failed ? (
                        <RotateCw
                            color={
                                item.blocked ? colors.danger : colors.textMuted
                            }
                            size={13}
                        />
                    ) : (
                        <Clock color={colors.textMuted} size={13} />
                    )}
                </View>
            </Frame>
        </PressableScale>
    );
}

/** An internal note: only the team sees it. */
export function NoteCard({ note }: { note: Schemas['ConversationNote'] }) {
    const { t, intl } = useI18n();
    const { colors, radius, spacing } = useTheme();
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
                width: '92%',
                marginVertical: spacing.xs,
                padding: spacing.md,
                borderRadius: radius.lg,
                backgroundColor: colors.surfaceSunken,
                borderWidth: 1,
                borderStyle: 'dashed',
                borderColor: colors.warning,
                gap: spacing.xs,
            }}
        >
            <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
                <StickyNote color={colors.warning} size={14} />
                <Text variant="caption" color="textMuted" style={{ flex: 1 }}>
                    {t('inbox.notes.by', { name: author })}
                    {note.for_ai ? ` · ${t('inbox.notes.forAi')}` : ''}
                </Text>
                <Text variant="caption" color="textMuted">
                    {clockTime(note.created_at, intl)}
                </Text>
            </View>
            <WaText text={note.body} />
        </View>
    );
}

export function EventLine({ event }: { event: Schemas['ConversationEvent'] }) {
    const { t } = useI18n();
    return (
        <Text
            variant="caption"
            color="textMuted"
            align="center"
            style={{ marginVertical: 6, paddingHorizontal: 24 }}
        >
            {eventText(t, event)}
        </Text>
    );
}

export function DayLine({ label }: { label: string }) {
    const { colors, radius, spacing } = useTheme();
    return (
        <View style={{ alignItems: 'center', marginVertical: spacing.sm }}>
            <Text
                variant="caption"
                color="textMuted"
                role="heading"
                style={{
                    paddingHorizontal: spacing.md,
                    paddingVertical: 2,
                    borderRadius: radius.full,
                    backgroundColor: colors.surfaceSunken,
                    overflow: 'hidden',
                }}
            >
                {label}
            </Text>
        </View>
    );
}
