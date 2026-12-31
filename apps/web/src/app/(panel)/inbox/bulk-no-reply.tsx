'use client';

import { useId } from 'react';
import { MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/confirm';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useT } from '@/i18n/client';
import {
    markNoReply,
    undoNoReply,
    useInbox,
    useInboxState,
    type NoReplyResult,
} from './inbox-live';

/** Long enough to read the number and to change one's mind. */
const UNDO_MS = 15_000;

/**
 * "No reply needed" for the chosen conversations, or for every waiting one
 * of the present filters after their number was shown. Those the team was
 * asked to take over stay unless the member says so.
 */
export function BulkNoReply({
    filtered,
    busy,
    setBusy,
}: {
    filtered: boolean;
    busy: boolean;
    setBusy: (busy: boolean) => void;
}) {
    const t = useT();
    const ask = useConfirm();
    const { store, chosen, setChosen } = useInbox();
    const { query } = useInboxState();

    const show = () => {
        store.reload();
        store.refresh(['conversation', 'events'], 0);
    };
    const failed = (err: unknown) => {
        toast.error(
            (err instanceof Error && err.message) ||
                t('inbox.noReply.bulk.failed'),
        );
    };
    const undo = async (batch: string) => {
        try {
            const { restored, skipped } = await undoNoReply(batch);
            show();
            toast.success(
                t('inbox.noReply.bulk.undone', { count: restored }),
                skipped > 0
                    ? {
                          description: t('inbox.noReply.bulk.changed', {
                              count: skipped,
                          }),
                      }
                    : undefined,
            );
        } catch (err) {
            failed(err);
        }
    };
    /** The member's answer: whether those handed over go, too; null: no. */
    const confirmed = async (n: NoReplyResult) => {
        let handedOver = false;
        const ok = await ask({
            title: t('inbox.noReply.bulk.title'),
            description: (
                <NoReplyQuestion
                    free={n.marked}
                    handed={n.handed_over}
                    onHanded={(v) => (handedOver = v)}
                />
            ),
            confirmLabel: t('inbox.noReply.set'),
        });
        return ok ? handedOver : null;
    };
    const run = async (choice: { ids: string[] } | { query: string }) => {
        setBusy(true);
        try {
            const n = await markNoReply(choice, { dryRun: true });
            if (n.marked + n.handed_over === 0) {
                toast.info(t('inbox.noReply.bulk.none'));
                return;
            }
            // A choice made one by one needs no second look, unless a
            // person was asked for in some of them.
            const handedOver =
                'query' in choice || n.handed_over > 0
                    ? await confirmed(n)
                    : false;
            if (handedOver === null) return;
            const done = await markNoReply(choice, {
                asOf: n.as_of,
                handedOver,
            });
            show();
            const batch = done.batch_id;
            if (!batch) {
                toast.info(t('inbox.noReply.bulk.none'));
                return;
            }
            setChosen(null);
            toast.success(
                t('inbox.noReply.bulk.done', { count: done.marked }),
                {
                    duration: UNDO_MS,
                    description:
                        done.skipped > 0
                            ? t('inbox.noReply.bulk.skipped', {
                                  count: done.skipped,
                              })
                            : undefined,
                    action: {
                        label: t('inbox.noReply.bulk.undo'),
                        onClick: () => void undo(batch),
                    },
                },
            );
        } catch (err) {
            failed(err);
        } finally {
            setBusy(false);
        }
    };
    return (
        <div className="flex flex-wrap gap-2">
            <Button
                size="sm"
                variant="secondary"
                disabled={busy || !chosen?.size}
                title={t('inbox.noReply.setHint')}
                onClick={() => void run({ ids: [...(chosen ?? [])] })}
                data-testid="bulk-no-reply"
            >
                <MailCheck /> {t('inbox.noReply.set')}
            </Button>
            <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void run({ query })}
                data-testid="bulk-no-reply-all"
            >
                {t(
                    filtered
                        ? 'inbox.noReply.bulk.filtered'
                        : 'inbox.noReply.bulk.all',
                )}
            </Button>
        </div>
    );
}

/** What the dialog says; it is one paragraph for screen readers. */
function NoReplyQuestion({
    free,
    handed,
    onHanded,
}: {
    free: number;
    handed: number;
    onHanded: (v: boolean) => void;
}) {
    const t = useT();
    const id = useId();
    return (
        <>
            <span className="block">
                {t('inbox.noReply.bulk.question', { count: free })}
            </span>
            {handed > 0 && (
                <span className="mt-3 block" data-testid="bulk-handed-over">
                    <span className="block font-medium text-foreground">
                        {t('inbox.noReply.bulk.handedOver', { count: handed })}
                    </span>
                    <span className="mt-2 flex items-center gap-2">
                        <Checkbox
                            id={id}
                            onCheckedChange={(v) => onHanded(v === true)}
                        />
                        <label htmlFor={id}>
                            {t('inbox.noReply.bulk.include')}
                        </label>
                    </span>
                </span>
            )}
        </>
    );
}
