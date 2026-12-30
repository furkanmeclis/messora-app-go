'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { AlertCircle, RotateCw, X } from 'lucide-react';
import { reportClientError } from '@/components/error-reporter';
import { newIdempotencyKey } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import { isStaleBuild } from '@/lib/client-error';
import type { ActionResult } from '@/lib/types';
import {
    beginSend,
    endSend,
    isAnswered,
    onUnsent,
    unsentSnapshot,
    type Unsent,
} from '@/lib/unsent';

/**
 * Runs a server action; a connection that drops is a failed result, not an
 * error that replaces the page and what was typed on it.
 */
export async function orUndelivered<T>(
    run: () => Promise<ActionResult<T>>,
    message: string,
): Promise<ActionResult<T>> {
    try {
        return await run();
    } catch (err) {
        unstable_rethrow(err); // an ended session's redirect
        // The listener of ErrorReporter asks to reload an outdated tab.
        if (isStaleBuild(err)) window.reportError(err);
        else reportClientError('rejection', err);
        return { ok: false, code: 'NOT_DELIVERED', message };
    }
}

/**
 * Sends contents that must arrive exactly once, and tells which did not get
 * an answer (lib/unsent.ts). scope names the member and the place.
 */
export function useUnsent<C>(
    scope: string,
    identity?: (content: C) => unknown,
) {
    const t = useT();
    const snapshot = useSyncExternalStore(
        onUnsent,
        () => unsentSnapshot(scope),
        () => '',
    );
    const unsent = useMemo<Unsent<C>[]>(
        () => (snapshot ? JSON.parse(snapshot) : []),
        [snapshot],
    );
    const deliver = async <T,>(
        content: C,
        run: (content: C, key: string) => Promise<ActionResult<T>>,
    ): Promise<ActionResult<T>> => {
        const entry = beginSend(scope, content, newIdempotencyKey, identity);
        let answered = false;
        try {
            const r = await orUndelivered(
                () => run(entry.content, entry.key),
                t('inbox.unsent.toast'),
            );
            answered = isAnswered(r);
            return r;
        } finally {
            endSend(scope, entry.key, answered);
        }
    };
    const discard = (key: string) => endSend(scope, key, true);
    return { unsent, deliver, discard };
}

/** One unconfirmed message or note, with the way to send it. */
export function UnsentNotice({
    title,
    preview,
    pending,
    onRetry,
    onDiscard,
}: {
    title: string;
    preview: string;
    pending: boolean;
    onRetry: () => void;
    onDiscard: () => void;
}) {
    const t = useT();
    return (
        <div
            role="alert"
            data-testid="unsent"
            className="flex flex-wrap items-start justify-end gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-2 text-sm"
        >
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
            <div className="min-w-0 flex-1 basis-52">
                <p className="font-medium text-destructive">{title}</p>
                <p className="line-clamp-2 break-words">{preview}</p>
                <p className="text-xs text-muted-foreground">
                    {t('inbox.unsent.hint')}
                </p>
            </div>
            <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={onRetry}
            >
                <RotateCw /> {t('common.retry')}
            </Button>
            <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                disabled={pending}
                aria-label={t('common.discard')}
                title={t('common.discard')}
                onClick={onDiscard}
            >
                <X />
            </Button>
        </div>
    );
}
