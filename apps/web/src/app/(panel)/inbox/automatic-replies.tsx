'use client';

import { useTransition } from 'react';
import { CirclePause, CirclePlay } from 'lucide-react';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import type { Conversation } from '@/lib/types';
import { automaticRepliesAction } from './actions';
import { useInbox } from './inbox-live';

/** On a number that is open to ClickFix: who answers automatically, and the
 * pause an agent of either side causes by writing. */
export function AutomaticReplies({
    c,
    canReply,
}: {
    c: Conversation;
    canReply: boolean;
}) {
    const t = useT();
    const { store } = useInbox();
    const [busy, start] = useTransition();
    const a = c.automatic_replies;
    if (!a || (a.ai_replies === 'off' && a.automations === 'off')) return null;
    const { paused } = a;
    return (
        <>
            {a.ai_replies === 'clickfix' && !paused && (
                <Badge variant="secondary" data-testid="replies-by-clickfix">
                    {t('clickfix.thread.byClickfix')}
                </Badge>
            )}
            {canReply && (
                <Button
                    variant={paused ? 'outline' : 'ghost'}
                    size="sm"
                    disabled={busy}
                    title={t(
                        paused
                            ? 'clickfix.thread.resumeHint'
                            : 'clickfix.thread.pauseHint',
                    )}
                    data-testid="automatic-replies"
                    data-paused={paused}
                    onClick={() =>
                        start(async () => {
                            notify(await automaticRepliesAction(c.id, !paused));
                            store.changed(c.id, ['conversation', 'events']);
                        })
                    }
                >
                    {paused ? <CirclePlay /> : <CirclePause />}
                    {t(
                        paused
                            ? 'clickfix.thread.resume'
                            : 'clickfix.thread.pause',
                    )}
                </Button>
            )}
        </>
    );
}
