'use client';

import { Headset, Lock, UserRound } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { useT } from '@/i18n/client';
import type { MessageKey, Translate } from '@/i18n/translate';
import { adminStatus } from '@/lib/support';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { AttachmentChip } from './attachments';
import { EmailInfo } from './email-original';
import { Markdown } from './markdown';

type Message = Schemas['SupportMessage'];

/** The text of a system event of the thread. */
export function eventText(
    t: Translate,
    m: Message,
    categoryLabel: (key: string) => string,
    side: 'customer' | 'support',
): string {
    const d = (m.event_data ?? {}) as Record<string, unknown>;
    const s = (v: unknown) => (typeof v === 'string' ? v : String(v ?? ''));
    switch (m.event) {
        case 'status':
            return t('support.events.status', {
                to:
                    side === 'support'
                        ? adminStatus(t, s(d.to))
                        : t(`support.status.${s(d.to)}` as MessageKey),
            });
        case 'priority':
            return t('support.events.priority', {
                to: t(`support.priority.${s(d.to)}` as MessageKey),
            });
        case 'category':
            return t('support.events.category', { to: categoryLabel(s(d.to)) });
        case 'assigned':
            return d.assignee
                ? t('support.events.assigned', { name: s(d.assignee) })
                : t('support.events.unassigned');
        case 'merged':
            return t('support.events.merged', { number: s(d.into_number) });
        case 'merged_from':
            return t('support.events.merged_from', {
                number: s(d.from_number),
            });
        case 'support_access':
            return t('support.events.support_access', {
                minutes: s(d.minutes),
            });
        case 'auto_closed':
            return t('support.events.auto_closed', { days: s(d.days) });
        case 'rated':
            return t('support.events.rated', { rating: s(d.rating) });
        case 'from_feedback':
            return t('support.events.from_feedback');
        case 'email_received':
            return t('support.events.email_received', {
                from: m.email?.from ?? '',
            });
        case 'email_failed':
            return t('support.events.email_failed', { error: s(d.error) });
    }
    return m.event ?? '';
}

/**
 * A ticket's conversation: the description first, then replies (the
 * customer on the left, the support team on the right), internal notes
 * (platform only) and system events as small lines.
 */
export function Thread({
    ticket,
    messages,
    attachments,
    attachmentHref,
    categoryLabel,
    side,
    requesterName,
    emailHtmlHref,
}: {
    ticket: Schemas['SupportTicket'];
    /** The external sender of an e-mail ticket (platform). */
    requesterName?: string;
    /** The sanitized original HTML of an e-mail message (platform). */
    emailHtmlHref?: (id: string) => string;
    messages: Message[];
    attachments: Schemas['SupportAttachment'][];
    attachmentHref: (id: string) => string;
    categoryLabel: (key: string) => string;
    /** Whose view: the customer's own messages or the support team's. */
    side: 'customer' | 'support';
}) {
    const t = useT();
    const fmt = useFormatDateTime();
    const bubble = (
        key: string,
        who: 'customer' | 'support',
        name: string,
        at: string,
        body: string,
        files: Schemas['SupportAttachment'][],
        internal = false,
        testId = 'support-message',
        email?: Message['email'],
        messageId?: string,
    ) => {
        const mine = who === side;
        return (
            <li
                key={key}
                className={cn('flex gap-3', mine && 'flex-row-reverse')}
                data-testid={testId}
                data-author={who}
            >
                <span
                    className={cn(
                        'flex size-8 shrink-0 items-center justify-center rounded-full',
                        who === 'support'
                            ? 'bg-primary/10 text-primary'
                            : 'bg-muted text-muted-foreground',
                        internal &&
                            'bg-amber-500/15 text-amber-700 dark:text-amber-400',
                    )}
                >
                    {internal ? (
                        <Lock className="size-4" />
                    ) : who === 'support' ? (
                        <Headset className="size-4" />
                    ) : (
                        <UserRound className="size-4" />
                    )}
                </span>
                <div
                    className={cn(
                        'grid max-w-[min(42rem,85%)] gap-2 rounded-2xl border p-3',
                        who === 'support'
                            ? 'border-primary/20 bg-primary/5'
                            : 'bg-card',
                        internal &&
                            'border-dashed border-amber-500/50 bg-amber-500/5',
                    )}
                >
                    <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">
                            {name}
                        </span>
                        {internal && (
                            <span className="font-medium text-amber-700 dark:text-amber-400">
                                {t('support.thread.internal')}
                            </span>
                        )}
                        {email && <span>· {t('support.admin.email.via')}</span>}
                        <time dateTime={at}>{fmt(at)}</time>
                    </div>
                    <Markdown text={body} />
                    {email && email.direction === 'in' && (
                        <EmailInfo
                            email={email}
                            htmlHref={
                                messageId && emailHtmlHref
                                    ? emailHtmlHref(messageId)
                                    : undefined
                            }
                        />
                    )}
                    {files.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                            {files.map((a) => (
                                <AttachmentChip
                                    key={a.id}
                                    a={a}
                                    href={attachmentHref(a.id)}
                                />
                            ))}
                        </div>
                    )}
                </div>
            </li>
        );
    };
    const nameOf = (m: Message) => {
        if (m.author_kind === 'support') {
            return side === 'support'
                ? (m.author?.name ?? t('support.thread.support'))
                : `${m.author?.name ? m.author.name.split(' ')[0] + ' · ' : ''}${t('support.thread.support')}`;
        }
        return m.author?.name ?? t('support.thread.you');
    };
    return (
        <ol className="grid gap-4" data-testid="support-thread">
            {bubble(
                'description',
                'customer',
                ticket.created_by?.name ||
                    requesterName ||
                    t('support.thread.you'),
                ticket.created_at,
                ticket.description,
                attachments,
                false,
                'support-description',
            )}
            {messages.map((m) =>
                m.event === 'email_received' ? (
                    <li
                        key={m.id}
                        className="grid justify-items-center gap-2 text-xs text-muted-foreground"
                        data-testid="support-event"
                    >
                        <span className="flex items-center gap-2">
                            <span>{eventText(t, m, categoryLabel, side)}</span>
                            <span aria-hidden>·</span>
                            <time dateTime={m.created_at}>
                                {fmt(m.created_at)}
                            </time>
                        </span>
                        {m.email && (
                            <EmailInfo
                                email={m.email}
                                htmlHref={emailHtmlHref?.(m.id)}
                            />
                        )}
                        {m.attachments.length > 0 && (
                            <div className="flex flex-wrap justify-center gap-2">
                                {m.attachments.map((a) => (
                                    <AttachmentChip
                                        key={a.id}
                                        a={a}
                                        href={attachmentHref(a.id)}
                                    />
                                ))}
                            </div>
                        )}
                    </li>
                ) : m.event ? (
                    <li
                        key={m.id}
                        className={cn(
                            'flex items-center justify-center gap-2 text-xs text-muted-foreground',
                            m.internal && 'text-amber-700 dark:text-amber-400',
                        )}
                        data-testid="support-event"
                    >
                        {m.internal && <Lock className="size-3" />}
                        <span>{eventText(t, m, categoryLabel, side)}</span>
                        <span aria-hidden>·</span>
                        <time dateTime={m.created_at}>{fmt(m.created_at)}</time>
                    </li>
                ) : (
                    bubble(
                        m.id,
                        m.author_kind === 'support' ? 'support' : 'customer',
                        nameOf(m),
                        m.created_at,
                        m.body,
                        m.attachments,
                        m.internal,
                        'support-message',
                        m.email,
                        m.id,
                    )
                ),
            )}
        </ol>
    );
}
