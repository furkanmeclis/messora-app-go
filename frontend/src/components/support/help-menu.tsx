'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
    BookOpen,
    CircleHelp,
    LifeBuoy,
    MessageSquareHeart,
    Plus,
} from 'lucide-react';
import { useHelpLink } from '@/components/help-link';
import { notify } from '@/components/notify';
import { useRealtimeEvents } from '@/components/realtime';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarMenuButton } from '@/components/ui/sidebar';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { RATING_EMOJI, readClientContext } from '@/lib/support';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    sendFeedbackAction,
    supportOptionsAction,
    supportSummaryAction,
} from '@/app/(panel)/support/actions';
import { AttachmentPicker, type Pending } from './attachments';

/** The quick feedback dialog: emoji scale, text and an optional screenshot. */
export function FeedbackDialog({
    open,
    onOpenChange,
}: {
    open: boolean;
    onOpenChange: (o: boolean) => void;
}) {
    const t = useT();
    const [rating, setRating] = useState(0);
    const [message, setMessage] = useState('');
    const [files, setFiles] = useState<Pending[]>([]);
    const [limits, setLimits] = useState<
        Schemas['SupportAttachmentLimits'] | null
    >(null);
    const [pending, start] = useTransition();

    useEffect(() => {
        if (!open) return;
        if (!limits) {
            void supportOptionsAction().then(
                (r) => r.ok && setLimits(r.data.attachments),
            );
        }
    }, [open, limits]);

    const reset = () => {
        setRating(0);
        setMessage('');
        setFiles([]);
    };
    const submit = () =>
        start(async () => {
            const r = await sendFeedbackAction({
                rating,
                message: message.trim() || undefined,
                context: readClientContext(window),
                attachment_ids: files.map((f) => f.id),
            });
            if (notify(r)) {
                reset();
                onOpenChange(false);
            }
        });

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent data-testid="feedback-dialog">
                <DialogHeader>
                    <DialogTitle>{t('support.feedback.title')}</DialogTitle>
                    <DialogDescription>
                        {t('support.feedback.description')}
                    </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4">
                    <div
                        className="flex justify-between gap-2"
                        role="radiogroup"
                        aria-label={t('support.feedback.pickRating')}
                    >
                        {RATING_EMOJI.map((e, i) => {
                            const v = i + 1;
                            const label = t(
                                `support.feedback.scale.${v}` as MessageKey,
                            );
                            return (
                                <button
                                    key={v}
                                    type="button"
                                    role="radio"
                                    aria-checked={rating === v}
                                    aria-label={label}
                                    data-testid={`feedback-rating-${v}`}
                                    onClick={() => setRating(v)}
                                    className={cn(
                                        'grid flex-1 justify-items-center gap-1 rounded-xl border p-2 text-xs transition',
                                        rating === v
                                            ? 'border-primary bg-primary/10 ring-2 ring-primary/30'
                                            : 'text-muted-foreground hover:bg-muted',
                                    )}
                                >
                                    <span className="text-2xl" aria-hidden>
                                        {e}
                                    </span>
                                    <span className="hidden sm:block">
                                        {label}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                    <Textarea
                        value={message}
                        maxLength={5000}
                        rows={4}
                        placeholder={t('support.feedback.messagePlaceholder')}
                        aria-label={t('support.feedback.message')}
                        onChange={(e) => setMessage(e.target.value)}
                        data-testid="feedback-message"
                    />
                    {limits && (
                        <AttachmentPicker
                            uploadUrl="/bff/support-upload"
                            limits={limits}
                            value={files}
                            onChange={setFiles}
                            max={3}
                            screenshotLabel={t('support.feedback.screenshot')}
                        />
                    )}
                </div>
                <DialogFooter>
                    <Button
                        onClick={submit}
                        disabled={pending || rating === 0}
                        data-testid="feedback-submit"
                    >
                        {pending && <Spinner />}
                        {t('support.feedback.submit')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/**
 * "Help & support" in the sidebar footer: the help center (when the
 * platform has one), the tickets, a new ticket about the current page and
 * quick feedback, with a badge for unread replies
 * (refreshed when the support team answers: realtime notice).
 */
export function HelpMenu() {
    const t = useT();
    const pathname = usePathname();
    const [unread, setUnread] = useState(0);
    const [feedback, setFeedback] = useState(false);
    const helpCenter = useHelpLink();

    const load = useCallback(() => {
        void supportSummaryAction().then((s) => s && setUnread(s.unread));
    }, []);
    useEffect(() => {
        load();
    }, [load, pathname]);
    // FeedbackDialog can also be opened from elsewhere (user menu).
    useEffect(() => {
        const open = () => setFeedback(true);
        window.addEventListener('messora:feedback-open', open);
        return () => window.removeEventListener('messora:feedback-open', open);
    }, []);
    // The notification centre (P6) shows the notice itself; the badge
    // follows support replies.
    useRealtimeEvents((_c, e) => {
        if (e.type === 'notification.created' && e.kind === 'support.reply') {
            load();
        }
    });

    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <SidebarMenuButton
                        tooltip={t('support.help.menu')}
                        data-testid="help-menu"
                    >
                        <CircleHelp />
                        <span>{t('support.help.menu')}</span>
                        {unread > 0 && (
                            <Badge
                                className="ml-auto"
                                data-testid="help-unread"
                            >
                                {t('support.help.unread', { count: unread })}
                            </Badge>
                        )}
                    </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="top" align="start" className="w-60">
                    {helpCenter && (
                        <DropdownMenuItem asChild>
                            <a
                                href={helpCenter}
                                target="_blank"
                                rel="noopener"
                                data-testid="help-center"
                            >
                                <BookOpen className="size-4" />
                                {t('support.help.center')}
                            </a>
                        </DropdownMenuItem>
                    )}
                    <DropdownMenuItem asChild>
                        <Link href="/support" prefetch={false}>
                            <LifeBuoy className="size-4" />
                            {t('support.help.tickets')}
                            {unread > 0 && (
                                <Badge className="ml-auto">{unread}</Badge>
                            )}
                        </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <Link
                            href={`/support/new?from=${encodeURIComponent(pathname)}`}
                            prefetch={false}
                        >
                            <Plus className="size-4" />
                            {t('support.help.newTicket')}
                        </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        onSelect={() => setFeedback(true)}
                        data-testid="feedback-open"
                    >
                        <MessageSquareHeart className="size-4" />
                        {t('support.feedback.menu')}
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
            <FeedbackDialog open={feedback} onOpenChange={setFeedback} />
        </>
    );
}
