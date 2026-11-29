import { LifeBuoy, Star } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n, useT } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    Avatar,
    Badge,
    Button,
    Card,
    EmptyState,
    ErrorState,
    LoadingState,
    PressableScale,
    Text,
    TextField,
    useToast,
    type BadgeTone,
} from '@/ui';

import {
    canRate,
    useCloseTicket,
    useRateTicket,
    useReplyTicket,
    useTicket,
    type SupportAttachment,
    type TicketDetail,
    type TicketStatus,
} from './api';
import { AttachmentList, AttachmentPicker } from './attachments';
import { MarkdownEditor } from './markdown-editor';
import { MarkdownView } from './markdown-view';

export const STATUS_TONE: Record<TicketStatus, BadgeTone> = {
    open: 'primary',
    pending: 'warning',
    resolved: 'success',
    closed: 'neutral',
};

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

export function NoTicketSelected() {
    const t = useT();
    return <EmptyState icon={LifeBuoy} title={t('support.selectTicket')} />;
}

/** A ticket: what was asked, the conversation, reply, close, rating. */
export function TicketView({ id }: { id: string }) {
    const t = useT();
    const q = useTicket(id);
    if (q.isPending) return <LoadingState />;
    if (q.isError || !q.data)
        return (
            <ErrorState
                body={errorMessage(t, q.error)}
                onRetry={() => void q.refetch()}
            />
        );
    return <TicketBody ticket={q.data} />;
}

function TicketBody({ ticket }: { ticket: TicketDetail }) {
    const t = useT();
    const { intl } = useI18n();
    const toast = useToast();
    const { colors, spacing, radius } = useTheme();
    const reply = useReplyTicket(ticket.id);
    const close = useCloseTicket(ticket.id);
    const [body, setBody] = useState('');
    const [files, setFiles] = useState<SupportAttachment[]>([]);
    const merged = ticket.merged_into;
    const finished = ticket.status === 'resolved' || ticket.status === 'closed';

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
    const toggle = () =>
        close.mutate(!finished, {
            onError: (err) => toast.show(errorMessage(t, err), 'error'),
        });

    return (
        <ScrollView
            testID="ticket-view"
            contentContainerStyle={{
                padding: spacing.lg,
                gap: spacing.md,
                paddingBottom: spacing.xxl,
            }}
            keyboardShouldPersistTaps="handled"
        >
            <View style={{ gap: spacing.xs }}>
                <Text variant="caption" color="textMuted">
                    {ticket.number} · {ticket.category} ·{' '}
                    {formatWhen(ticket.created_at, intl)}
                </Text>
                <Text variant="heading" role="heading">
                    {ticket.subject}
                </Text>
                <View
                    style={{
                        flexDirection: 'row',
                        gap: spacing.xs,
                        flexWrap: 'wrap',
                    }}
                >
                    <Badge
                        tone={STATUS_TONE[ticket.status]}
                        label={t(`support.status.${ticket.status}`)}
                    />
                    {ticket.priority !== 'normal' ? (
                        <Badge
                            tone="neutral"
                            label={t(`support.priority.${ticket.priority}`)}
                        />
                    ) : null}
                </View>
            </View>
            <Card>
                <View style={{ gap: spacing.sm }}>
                    <Text variant="caption" color="textMuted">
                        {ticket.created_by?.name ?? t('support.you')}
                    </Text>
                    <MarkdownView
                        source={ticket.description}
                        testID="ticket-description-view"
                    />
                    <AttachmentList items={ticket.attachments} />
                </View>
            </Card>

            {ticket.messages
                .filter((m) => !m.internal)
                .map((m) => {
                    if (m.author_kind === 'system' || m.event) {
                        const key =
                            m.event && EVENTS.has(m.event) ? m.event : 'other';
                        return (
                            <Text
                                key={m.id}
                                variant="caption"
                                color="textMuted"
                                align="center"
                            >
                                {t(`support.events.${key}` as MessageKey)} ·{' '}
                                {formatWhen(m.created_at, intl)}
                            </Text>
                        );
                    }
                    const support = m.author_kind === 'support';
                    const name =
                        m.author?.name ??
                        (support ? t('support.team') : t('support.you'));
                    return (
                        <View
                            key={m.id}
                            testID={`ticket-message-${m.id}`}
                            style={{
                                flexDirection: 'row',
                                gap: spacing.sm,
                                alignItems: 'flex-start',
                            }}
                        >
                            <Avatar name={name} size={32} />
                            <View
                                style={{
                                    flex: 1,
                                    gap: spacing.xs,
                                    padding: spacing.md,
                                    borderRadius: radius.xl,
                                    backgroundColor: support
                                        ? colors.primarySoft
                                        : colors.surface,
                                    borderWidth: support ? 0 : 1,
                                    borderColor: colors.border,
                                }}
                            >
                                <Text
                                    variant="caption"
                                    color={
                                        support ? 'onPrimarySoft' : 'textMuted'
                                    }
                                >
                                    {name}
                                    {support
                                        ? ` · ${t('support.team')}`
                                        : ''} · {formatWhen(m.created_at, intl)}
                                </Text>
                                <MarkdownView source={m.body} />
                                <AttachmentList items={m.attachments} />
                            </View>
                        </View>
                    );
                })}

            {merged ? (
                <Text color="textMuted">
                    {t('support.merged', { number: merged.number })}
                </Text>
            ) : null}

            {ticket.rating ? (
                <View
                    accessible
                    accessibilityLabel={t('support.rating.given', {
                        count: ticket.rating,
                    })}
                    style={{ gap: spacing.xxs }}
                >
                    <Stars value={ticket.rating} />
                    {ticket.rating_comment ? (
                        <Text color="textMuted">{ticket.rating_comment}</Text>
                    ) : null}
                </View>
            ) : canRate(ticket) ? (
                <RatingCard id={ticket.id} />
            ) : null}

            {ticket.can_reply && !merged ? (
                <View style={{ gap: spacing.md }}>
                    <MarkdownEditor
                        testID="ticket-reply"
                        label={t('support.reply')}
                        value={body}
                        onChange={setBody}
                        placeholder={
                            finished
                                ? t('support.replyReopens')
                                : t('support.replyPlaceholder')
                        }
                        maxLength={20000}
                        minHeight={100}
                    />
                    <AttachmentPicker value={files} onChange={setFiles} />
                    <View
                        style={{
                            flexDirection: 'row',
                            gap: spacing.sm,
                            flexWrap: 'wrap',
                        }}
                    >
                        <Button
                            testID="ticket-reply-send"
                            label={t('common.send')}
                            onPress={send}
                            disabled={!body.trim()}
                            loading={reply.isPending}
                        />
                        <Button
                            testID="ticket-toggle"
                            variant="secondary"
                            label={
                                finished
                                    ? t('support.reopen')
                                    : t('support.close')
                            }
                            onPress={toggle}
                            loading={close.isPending}
                        />
                    </View>
                </View>
            ) : null}
        </ScrollView>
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
                    <PressableScale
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
                    </PressableScale>
                );
            })}
        </View>
    );
}

function RatingCard({ id }: { id: string }) {
    const t = useT();
    const toast = useToast();
    const { spacing } = useTheme();
    const rate = useRateTicket(id);
    const [stars, setStars] = useState(0);
    const [comment, setComment] = useState('');
    return (
        <Card testID="ticket-rating">
            <View style={{ gap: spacing.sm }}>
                <Text variant="label">{t('support.rating.title')}</Text>
                <Stars value={stars} onChange={setStars} />
                <TextField
                    label={t('support.rating.comment')}
                    value={comment}
                    onChangeText={setComment}
                    maxLength={2000}
                    placeholder={t('common.optional')}
                />
                <Button
                    testID="rating-send"
                    label={t('support.rating.send')}
                    disabled={stars === 0}
                    loading={rate.isPending}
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
        </Card>
    );
}
