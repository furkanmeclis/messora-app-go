'use client';

import { useTransition } from 'react';
import Link from 'next/link';
import { Bot, UserRoundCheck } from 'lucide-react';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { useT } from '@/i18n/client';
import { autoReplyReasons } from '@/lib/auto-replies';
import type { InboxMessage } from '@/lib/types';
import { setAutoReplyAction } from './actions';
import { useInbox } from './inbox-live';

/** Says whether a message is an automatic reply; one click, both ways. */
export function useAutoReplyCorrection(
    conversationId: string,
    m: InboxMessage,
) {
    const { store } = useInbox();
    const [busy, start] = useTransition();
    const correct = (automatic: boolean) =>
        start(async () => {
            notify(await setAutoReplyAction(conversationId, m.id, automatic));
            // The contact: the tag may come or go with it.
            store.changed(conversationId, [
                'messages',
                'conversation',
                'contact',
            ]);
        });
    return { busy, correct };
}

/** "Automatic reply" on a message, with why it is labelled. */
export function AutoReplyLabel({
    m,
    settingsHref,
    busy,
    onReal,
}: {
    m: InboxMessage;
    /** Set for members who may open the settings. */
    settingsHref?: string;
    busy?: boolean;
    /** Set for members who may correct it. */
    onReal?: () => void;
}) {
    const t = useT();
    const a = m.auto_reply;
    if (!a?.automatic) return null;
    const byTeam = a.decided_by === 'agent' || a.decided_by === 'same_text';
    return (
        <Popover>
            <PopoverTrigger
                className="inline-flex items-center gap-1 rounded text-[11px] font-medium text-sky-800 underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:text-sky-300"
                data-testid="auto-reply-label"
            >
                <Bot className="size-3" aria-hidden />
                {t('autoReplies.chat.label')}
            </PopoverTrigger>
            <PopoverContent
                align="start"
                collisionPadding={12}
                className="w-80 max-w-[calc(100vw-2rem)] space-y-3 text-sm"
                data-testid="auto-reply-why"
            >
                <div className="space-y-1.5">
                    <p className="font-medium">{t('autoReplies.chat.why')}</p>
                    <ul className="list-disc space-y-1 pl-4">
                        {autoReplyReasons(a, t).map((r) => (
                            <li key={r} className="break-words">
                                {r}
                            </li>
                        ))}
                    </ul>
                    {!byTeam && (
                        <p className="text-xs text-muted-foreground">
                            {t('autoReplies.chat.guess')}
                        </p>
                    )}
                </div>
                {(onReal || settingsHref) && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t pt-2">
                        {onReal && (
                            <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={onReal}
                                data-testid="auto-reply-real"
                            >
                                <UserRoundCheck />
                                {t('autoReplies.chat.markReal')}
                            </Button>
                        )}
                        {settingsHref && (
                            <Link
                                href={settingsHref}
                                className="text-xs text-primary underline-offset-4 hover:underline"
                            >
                                {t('autoReplies.chat.settings')}
                            </Link>
                        )}
                    </div>
                )}
            </PopoverContent>
        </Popover>
    );
}

/** The hover button that corrects the label. */
export function AutoReplyButton({
    automatic,
    busy,
    className,
    tabStop,
    onClick,
}: {
    /** What the message is now. */
    automatic: boolean;
    busy: boolean;
    className?: string;
    tabStop?: boolean;
    onClick: () => void;
}) {
    const t = useT();
    const label = t(
        automatic
            ? 'autoReplies.chat.markReal'
            : 'autoReplies.chat.markAutomatic',
    );
    return (
        <Button
            size="icon"
            variant="ghost"
            className={className}
            disabled={busy}
            aria-label={label}
            title={label}
            onClick={onClick}
            data-testid="auto-reply-toggle"
            data-message-action="auto-reply"
            tabIndex={tabStop ? undefined : -1}
        >
            {automatic ? (
                <UserRoundCheck className="size-4" />
            ) : (
                <Bot className="size-4" />
            )}
        </Button>
    );
}
