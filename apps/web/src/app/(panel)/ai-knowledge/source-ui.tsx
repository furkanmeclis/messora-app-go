'use client';

import { useEffect, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { FileText, Globe, MessageCircleQuestion } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import { isRunning } from '@/lib/knowledge';
import type { Schemas } from '@/lib/types';
import { deleteSourceAction, refreshSourceAction } from './actions';

export type Source = Schemas['KnowledgeSource'];

export const KIND_ICONS = {
    website: Globe,
    file: FileText,
    faq: MessageCircleQuestion,
} as const;

export const REFRESH = ['never', 'daily', 'weekly', 'monthly'] as const;

/** A source's state, by word and colour. */
export function StatusBadge({ source: s }: { source: Source }) {
    const t = useT();
    return (
        <Badge
            variant="outline"
            data-status={s.status}
            className={
                s.status === 'ready'
                    ? 'border-success/40 bg-success/10 text-success'
                    : s.status === 'failed'
                      ? 'border-destructive/40 bg-destructive/10 text-destructive'
                      : ''
            }
        >
            {isRunning(s) && <Spinner aria-hidden />}
            {t(`knowledge.statuses.${s.status}`)}
        </Badge>
    );
}

/** Reloads the page's data every few seconds while something is read. */
export function useRefreshWhile(running: boolean) {
    const router = useRouter();
    useEffect(() => {
        if (!running) return;
        const id = setInterval(() => {
            if (!document.hidden) router.refresh();
        }, 3000);
        return () => clearInterval(id);
    }, [running, router]);
}

/** Refresh and delete, as the list and the source's page offer them. */
export function useSourceActions(after?: () => void) {
    const t = useT();
    const ask = useConfirm();
    const router = useRouter();
    const [pending, start] = useTransition();
    return {
        pending,
        refresh: (s: Source) =>
            start(async () => {
                notify(await refreshSourceAction(s.id));
                router.refresh();
            }),
        remove: async (s: Source) => {
            const ok = await ask({
                title: t('knowledge.deleteTitle', { name: s.name }),
                description: t('knowledge.deleteBody'),
                confirmLabel: t('knowledge.delete'),
                destructive: true,
            });
            if (ok)
                start(async () => {
                    if (notify(await deleteSourceAction(s.id)))
                        (after ?? router.refresh)();
                });
        },
    };
}
