'use client';

import { useState } from 'react';
import { ListChecks, MailOpen, X } from 'lucide-react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/confirm';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import type { ReadChoice } from '@/lib/inbox-live';
import { BulkNoReply } from './bulk-no-reply';
import { countUnread, MAX_CHOSEN, useInbox, useInboxState } from './inbox-live';

/** Starts and ends choosing conversations in the list. */
export function BulkReadButton() {
    const t = useT();
    const { chosen, setChosen } = useInbox();
    return (
        <Button
            size="icon"
            variant="ghost"
            aria-label={t('inbox.bulk.button')}
            title={t('inbox.bulk.button')}
            aria-pressed={!!chosen}
            onClick={() => setChosen(chosen ? null : new Set())}
            data-testid="bulk-button"
        >
            <ListChecks />
        </Button>
    );
}

/**
 * Marks conversations read together: the chosen ones, or every unread one
 * of the present filters, also those not loaded, after their number was
 * shown. Customers get no read receipts for it (see docs/INBOX.md). Members
 * who may answer can also say that they need no reply.
 */
export function BulkReadBar({
    filtered,
    canReply,
}: {
    filtered: boolean;
    canReply: boolean;
}) {
    const t = useT();
    const ask = useConfirm();
    const { store, chosen, setChosen } = useInbox();
    const { rows, query } = useInboxState();
    const [busy, setBusy] = useState(false);
    if (!chosen) return null;
    const run = async (choose: () => Promise<ReadChoice | null>) => {
        setBusy(true);
        try {
            const choice = await choose();
            if (!choice) return;
            const count = await store.readMany(choice);
            toast.success(t('inbox.bulk.done', { count }));
            setChosen(null);
        } catch (err) {
            toast.error(
                (err instanceof Error && err.message) || t('inbox.bulk.failed'),
            );
        } finally {
            setBusy(false);
        }
    };
    const all = async () => {
        const { count, as_of: asOf } = await countUnread(query);
        if (count === 0) {
            toast.info(t('inbox.bulk.none'));
            return null;
        }
        const ok = await ask({
            title: t('inbox.bulk.confirmTitle', { count }),
            description: t(
                filtered
                    ? 'inbox.bulk.confirmFiltered'
                    : 'inbox.bulk.confirmAll',
            ),
            confirmLabel: t('inbox.bulk.confirm', { count }),
        });
        return ok ? { query, asOf, count } : null;
    };
    const shown = rows.slice(0, MAX_CHOSEN);
    const every = shown.length > 0 && shown.every((c) => chosen.has(c.id));
    return (
        <div
            role="group"
            aria-label={t('inbox.bulk.button')}
            className="space-y-2 border-b bg-muted/40 px-3 py-2 text-sm"
            data-testid="bulk-bar"
        >
            <div className="flex items-center justify-between gap-2">
                <span role="status" data-testid="bulk-count">
                    {t('inbox.bulk.chosen', { count: chosen.size })}
                </span>
                <span className="flex items-center gap-1">
                    <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() =>
                            setChosen(
                                new Set(every ? [] : shown.map((c) => c.id)),
                            )
                        }
                    >
                        {t(every ? 'inbox.bulk.clear' : 'inbox.bulk.shown')}
                    </Button>
                    <Button
                        size="icon"
                        variant="ghost"
                        aria-label={t('common.close')}
                        onClick={() => setChosen(null)}
                    >
                        <X />
                    </Button>
                </span>
            </div>
            <div className="flex flex-wrap gap-2">
                <Button
                    size="sm"
                    disabled={busy || chosen.size === 0}
                    onClick={() => void run(async () => ({ ids: [...chosen] }))}
                    data-testid="bulk-read"
                >
                    {busy ? <Spinner /> : <MailOpen />} {t('inbox.bulk.read')}
                </Button>
                <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void run(all)}
                    data-testid="bulk-read-all"
                >
                    {t(
                        filtered
                            ? 'inbox.bulk.readFiltered'
                            : 'inbox.bulk.readAll',
                    )}
                </Button>
            </div>
            {canReply && (
                <BulkNoReply
                    filtered={filtered}
                    busy={busy}
                    setBusy={setBusy}
                />
            )}
        </div>
    );
}
