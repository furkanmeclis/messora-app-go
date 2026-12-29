'use client';

import { useTransition } from 'react';
import { MailCheck, MailQuestion } from 'lucide-react';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import type { Conversation } from '@/lib/types';
import { noReplyAction } from './actions';
import { useInbox } from './inbox-live';

/** The customer waits, and a person would have to answer. */
export const waitsForUs = (c: Conversation) =>
    c.status === 'open' &&
    !!c.waiting_since &&
    c.owner_type !== 'ai' &&
    c.access !== 'read_only';

/** "Thank you" needs no answer: takes a conversation out of the waiting
 * list, and puts it back. */
export function NoReplyButton({ c }: { c: Conversation }) {
    const t = useT();
    const { store } = useInbox();
    const [busy, start] = useTransition();
    if (!c.no_reply_needed && !waitsForUs(c)) return null;
    if (c.access === 'read_only') return null;
    const needed = !!c.no_reply_needed;
    return (
        <Button
            variant={needed ? 'ghost' : 'outline'}
            size="sm"
            disabled={busy}
            title={needed ? undefined : t('inbox.noReply.setHint')}
            data-shortcut="w"
            data-shortcut-label={t(
                needed ? 'inbox.noReply.undo' : 'inbox.noReply.set',
            )}
            data-testid="no-reply"
            onClick={() =>
                start(async () => {
                    notify(await noReplyAction(c.id, needed));
                    store.changed(c.id);
                })
            }
        >
            {needed ? <MailQuestion /> : <MailCheck />}
            {t(needed ? 'inbox.noReply.undo' : 'inbox.noReply.set')}
        </Button>
    );
}

/** The same in the list, beside how long the customer has waited. */
export function ListNoReplyButton({
    c,
    name,
}: {
    c: Conversation;
    name: string;
}) {
    const t = useT();
    const { store } = useInbox();
    const [busy, start] = useTransition();
    return (
        <Button
            size="icon"
            variant="ghost"
            className="size-6 text-muted-foreground pointer-coarse:size-9"
            disabled={busy}
            aria-label={t('inbox.noReply.setFor', { name })}
            title={t('inbox.noReply.set')}
            data-testid="list-no-reply"
            onClick={() =>
                start(async () => {
                    notify(await noReplyAction(c.id, false));
                    store.changed(c.id);
                })
            }
        >
            <MailCheck className="size-3.5" />
        </Button>
    );
}
