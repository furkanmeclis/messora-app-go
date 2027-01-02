'use client';

import { useState } from 'react';
import {
    EllipsisVertical,
    ListChecks,
    MailCheck,
    MailOpen,
    SquareX,
    X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/confirm';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import type { ReadChoice } from '@/lib/inbox-live';
import { useBulkNoReply } from './bulk-no-reply';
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
    const noReply = useBulkNoReply(setBusy);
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
            icon: <MailOpen />,
        });
        return ok ? { query, asOf, count } : null;
    };
    const shown = rows.slice(0, MAX_CHOSEN);
    const every = shown.length > 0 && shown.every((c) => chosen.has(c.id));
    const chooseShown = () =>
        setChosen(new Set(every ? [] : shown.map((c) => c.id)));
    const readChosen = () => void run(async () => ({ ids: [...chosen] }));
    return (
        <div
            role="group"
            aria-label={t('inbox.bulk.button')}
            className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b bg-primary/[0.06] px-3 py-2 text-sm"
            data-testid="bulk-bar"
        >
            <label className="mr-auto flex min-h-7 items-center gap-2 font-medium pointer-coarse:min-h-9">
                <Checkbox
                    checked={every || (chosen.size > 0 && 'indeterminate')}
                    disabled={busy || shown.length === 0}
                    onCheckedChange={chooseShown}
                    aria-label={t(
                        every ? 'inbox.bulk.clear' : 'inbox.bulk.shown',
                    )}
                />
                <span role="status" data-testid="bulk-count">
                    {t('inbox.bulk.chosen', { count: chosen.size })}
                </span>
            </label>
            <span className="flex items-center gap-1">
                <Button
                    size={canReply ? 'icon-sm' : 'sm'}
                    variant={canReply ? 'outline' : 'default'}
                    className={canReply ? 'pointer-coarse:size-9' : undefined}
                    disabled={busy || chosen.size === 0}
                    aria-label={t('inbox.bulk.read')}
                    title={t('inbox.bulk.read')}
                    onClick={readChosen}
                    data-testid="bulk-read"
                >
                    {busy && !canReply ? <Spinner /> : <MailOpen />}
                    {!canReply && t('inbox.bulk.read')}
                </Button>
                {canReply && (
                    <Button
                        size="sm"
                        disabled={busy || chosen.size === 0}
                        title={t('inbox.noReply.setHint')}
                        onClick={() => void noReply({ ids: [...chosen] })}
                        data-testid="bulk-no-reply"
                    >
                        {busy ? <Spinner /> : <MailCheck />}
                        {t('inbox.noReply.set')}
                    </Button>
                )}
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            size="icon-sm"
                            variant="ghost"
                            className="pointer-coarse:size-9"
                            disabled={busy}
                            aria-label={t('inbox.bulk.more')}
                            title={t('inbox.bulk.more')}
                            data-testid="bulk-more"
                        >
                            <EllipsisVertical />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                        align="end"
                        className="w-auto max-w-80"
                    >
                        <DropdownMenuItem
                            disabled={shown.length === 0}
                            onSelect={chooseShown}
                        >
                            {every ? <SquareX /> : <ListChecks />}
                            {t(every ? 'inbox.bulk.clear' : 'inbox.bulk.shown')}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                            onSelect={() => void run(all)}
                            data-testid="bulk-read-all"
                        >
                            <MailOpen />
                            {t(
                                filtered
                                    ? 'inbox.bulk.readFiltered'
                                    : 'inbox.bulk.readAll',
                            )}
                        </DropdownMenuItem>
                        {canReply && (
                            <DropdownMenuItem
                                onSelect={() => void noReply({ query })}
                                data-testid="bulk-no-reply-all"
                            >
                                <MailCheck />
                                {t(
                                    filtered
                                        ? 'inbox.noReply.bulk.filtered'
                                        : 'inbox.noReply.bulk.all',
                                )}
                            </DropdownMenuItem>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
                <Button
                    size="icon-sm"
                    variant="ghost"
                    className="pointer-coarse:size-9"
                    aria-label={t('common.close')}
                    title={t('common.close')}
                    onClick={() => setChosen(null)}
                >
                    <X />
                </Button>
            </span>
        </div>
    );
}
