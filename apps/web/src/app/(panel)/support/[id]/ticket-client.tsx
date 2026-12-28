'use client';

import { useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CircleCheck, RotateCcw, Send } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { useFormatDateTime } from '@/components/display-preferences';
import { RichTextEditor } from '@/components/editor';
import { notify } from '@/components/notify';
import {
    AttachmentPicker,
    type Pending,
} from '@/components/support/attachments';
import { useTicketSeen } from '@/components/support/live';
import { Thread } from '@/components/support/thread';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { RATING_EMOJI } from '@/lib/support';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { PriorityBadge, StatusBadge } from '../support-client';
import {
    rateTicketAction,
    replyTicketAction,
    setTicketStatusAction,
} from '../actions';

type Detail = Schemas['SupportTicketDetail'];

export function TicketView({
    ticket,
    options,
}: {
    ticket: Detail;
    options: Schemas['SupportOptions'];
}) {
    const t = useT();
    const router = useRouter();
    const ask = useConfirm();
    const fmt = useFormatDateTime();
    const [body, setBody] = useState('');
    const [files, setFiles] = useState<Pending[]>([]);
    const paste = useRef<((files: File[]) => void) | null>(null);
    const [pending, start] = useTransition();
    useTicketSeen(ticket.last_activity_at);
    const label = (k: string) =>
        options.categories.find((c) => c.key === k)?.label ?? k;
    const done = ticket.status === 'resolved' || ticket.status === 'closed';

    const reply = () =>
        start(async () => {
            const r = await replyTicketAction(ticket.id, {
                body: body.trim(),
                attachment_ids: files.map((f) => f.id),
            });
            if (notify(r)) {
                setBody('');
                setFiles([]);
                router.refresh();
            }
        });
    const status = async (op: 'close' | 'reopen') => {
        if (op === 'close') {
            const ok = await ask({
                title: t('support.actions.closeConfirm'),
                description: t('support.actions.closeConfirmHint'),
                confirmLabel: t('support.actions.close'),
            });
            if (!ok) return;
        }
        start(async () => {
            if (notify(await setTicketStatusAction(ticket.id, op)))
                router.refresh();
        });
    };

    return (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <div className="grid gap-6">
                <Thread
                    ticket={ticket}
                    messages={ticket.messages}
                    attachments={ticket.attachments}
                    attachmentHref={(id) => `/bff/support-attachments/${id}`}
                    categoryLabel={label}
                    side="customer"
                />
                {ticket.merged_into ? (
                    <Alert>
                        <AlertDescription>
                            <Link
                                href={`/support/${ticket.merged_into.id}`}
                                className="underline"
                            >
                                {t('support.merged', {
                                    number: ticket.merged_into.number,
                                })}
                            </Link>
                        </AlertDescription>
                    </Alert>
                ) : ticket.can_reply ? (
                    <section
                        className="grid gap-3 rounded-xl border bg-card p-4"
                        data-testid="support-reply"
                    >
                        <h2 className="text-sm font-medium">
                            {t('support.thread.reply')}
                        </h2>
                        <RichTextEditor
                            value={body}
                            onChange={setBody}
                            placeholder={t('support.thread.replyPlaceholder')}
                            ariaLabel={t('support.thread.reply')}
                            testId="support-reply-body"
                            maxLength={20000}
                            onPasteFiles={(f) => paste.current?.(f)}
                        />
                        <AttachmentPicker
                            uploadUrl="/bff/support-upload"
                            limits={options.attachments}
                            value={files}
                            onChange={setFiles}
                            pasteRef={paste}
                        />
                        <div className="flex flex-wrap gap-2">
                            <Button
                                onClick={reply}
                                disabled={pending || !body.trim()}
                                data-testid="support-reply-send"
                            >
                                {pending ? <Spinner /> : <Send />}
                                {t('support.thread.send')}
                            </Button>
                        </div>
                    </section>
                ) : (
                    <p className="text-sm text-muted-foreground">
                        {t('support.readOnly')}
                    </p>
                )}
                {done && ticket.can_reply && !ticket.merged_into && (
                    <Rating ticket={ticket} />
                )}
            </div>
            <aside className="grid gap-4 rounded-xl border bg-card p-4 text-sm lg:sticky lg:top-20">
                <Link
                    href="/support"
                    className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                >
                    <ArrowLeft className="size-3.5" />
                    {t('support.back')}
                </Link>
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2">
                    <dt className="text-muted-foreground">
                        {t('support.columns.number')}
                    </dt>
                    <dd className="font-mono" data-testid="support-number">
                        {ticket.number}
                    </dd>
                    <dt className="text-muted-foreground">
                        {t('support.columns.status')}
                    </dt>
                    <dd>
                        <StatusBadge status={ticket.status} />
                    </dd>
                    <dt className="text-muted-foreground">
                        {t('support.columns.priority')}
                    </dt>
                    <dd>
                        <PriorityBadge priority={ticket.priority} />
                    </dd>
                    <dt className="text-muted-foreground">
                        {t('support.columns.category')}
                    </dt>
                    <dd>{label(ticket.category)}</dd>
                    <dt className="text-muted-foreground">
                        {t('support.columns.createdBy')}
                    </dt>
                    <dd className="truncate">
                        {ticket.created_by?.name ?? '—'}
                    </dd>
                    <dt className="text-muted-foreground">
                        {t('support.columns.updated')}
                    </dt>
                    <dd>{fmt(ticket.last_activity_at)}</dd>
                </dl>
                {ticket.can_reply &&
                    !ticket.merged_into &&
                    (done ? (
                        <Button
                            variant="outline"
                            onClick={() => void status('reopen')}
                            disabled={pending}
                            data-testid="support-reopen"
                        >
                            <RotateCcw />
                            {t('support.actions.reopen')}
                        </Button>
                    ) : (
                        <Button
                            variant="outline"
                            onClick={() => void status('close')}
                            disabled={pending}
                            data-testid="support-close"
                        >
                            <CircleCheck />
                            {t('support.actions.close')}
                        </Button>
                    ))}
            </aside>
        </div>
    );
}

/** The satisfaction rating of a resolved or closed ticket. */
function Rating({ ticket }: { ticket: Detail }) {
    const t = useT();
    const router = useRouter();
    const [rating, setRating] = useState(ticket.rating ?? 0);
    const [comment, setComment] = useState(ticket.rating_comment);
    const [pending, start] = useTransition();
    const submit = () =>
        start(async () => {
            if (
                notify(
                    await rateTicketAction(ticket.id, {
                        rating,
                        comment: comment.trim() || undefined,
                    }),
                )
            ) {
                router.refresh();
            }
        });
    return (
        <section
            className="grid gap-3 rounded-xl border bg-card p-4"
            data-testid="support-rating"
        >
            <h2 className="text-sm font-medium">
                {ticket.rating
                    ? t('support.rating.yours')
                    : t('support.rating.title')}
            </h2>
            <div
                className="flex gap-2"
                role="radiogroup"
                aria-label={t('support.rating.title')}
            >
                {RATING_EMOJI.map((e, i) => {
                    const v = i + 1;
                    return (
                        <button
                            key={v}
                            type="button"
                            role="radio"
                            aria-checked={rating === v}
                            title={t(
                                `support.rating.labels.${v}` as MessageKey,
                            )}
                            onClick={() => setRating(v)}
                            className={cn(
                                'flex size-11 items-center justify-center rounded-xl border text-2xl transition',
                                rating === v
                                    ? 'border-primary bg-primary/10 ring-2 ring-primary/30'
                                    : 'opacity-70 hover:opacity-100',
                            )}
                        >
                            <span aria-hidden>{e}</span>
                        </button>
                    );
                })}
            </div>
            <Textarea
                value={comment}
                maxLength={2000}
                placeholder={t('support.rating.comment')}
                onChange={(e) => setComment(e.target.value)}
                rows={2}
            />
            <div>
                <Button
                    onClick={submit}
                    disabled={pending || rating === 0}
                    variant="outline"
                >
                    {pending && <Spinner />}
                    {t('support.rating.submit')}
                </Button>
            </div>
        </section>
    );
}
