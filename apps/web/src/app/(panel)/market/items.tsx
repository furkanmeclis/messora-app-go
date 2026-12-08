'use client';

import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { byKind, canRestore, itemHref, itemStatus } from '@/lib/market';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { RestoreButton } from './restore-button';

type Item = Schemas['InstalledExtensionItem'];

const STATUS_STYLE: Record<ReturnType<typeof itemStatus>, string> = {
    present: 'text-muted-foreground',
    active: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    modified:
        'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300',
    submitted: 'border-sky-500/40 bg-sky-500/10 text-sky-800 dark:text-sky-300',
    missing: 'border-destructive/40 bg-destructive/10 text-destructive',
};

/**
 * The items an installation created or reused, grouped by kind, each with
 * its real state (in the workspace, edited, on, submitted to Meta,
 * deleted). With restore, deleted or edited automations and template
 * drafts get a restore button.
 */
export function InstalledItems({
    items,
    restore,
}: {
    items: Item[];
    restore?: {
        extensionKey: string;
        language: string;
        onRestored?: (i: Schemas['InstalledExtension']) => void;
    };
}) {
    const t = useT();
    return (
        <div className="space-y-4" data-testid="installed-items">
            {byKind(items).map(([kind, list]) => (
                <div key={kind}>
                    <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                        {t(`market.items.${kind}` as MessageKey)}
                    </p>
                    <ul className="divide-y rounded-lg border">
                        {list.map((it) => {
                            const status = itemStatus(it);
                            const meta = it.meta_templates ?? [];
                            return (
                                <li
                                    key={`${it.kind}-${it.key}`}
                                    className="flex min-h-10 items-center gap-2 px-3 py-1.5 text-sm"
                                    data-testid="installed-item"
                                    data-item-key={it.key}
                                    data-item-status={status}
                                >
                                    <div className="min-w-0 flex-1">
                                        {it.exists ? (
                                            <Link
                                                href={itemHref(
                                                    it.kind,
                                                    it.item_id,
                                                )}
                                                className="inline-flex max-w-full items-center gap-1 hover:underline"
                                            >
                                                <span className="truncate">
                                                    {it.name}
                                                </span>
                                                <ExternalLink className="size-3 shrink-0 text-muted-foreground" />
                                            </Link>
                                        ) : (
                                            <span
                                                className={cn(
                                                    'truncate',
                                                    status === 'missing' &&
                                                        'text-muted-foreground line-through',
                                                )}
                                            >
                                                {it.name}
                                            </span>
                                        )}
                                        {meta.length > 0 && (
                                            <p className="truncate text-xs text-muted-foreground">
                                                {t('market.state.meta', {
                                                    list: meta
                                                        .map(
                                                            (m) =>
                                                                `${m.language} · ${m.status.toLowerCase()}`,
                                                        )
                                                        .join(', '),
                                                })}
                                            </p>
                                        )}
                                    </div>
                                    {!it.created && it.exists && (
                                        <span className="shrink-0 text-xs text-muted-foreground">
                                            {t('market.install.reused')}
                                        </span>
                                    )}
                                    <Badge
                                        variant="outline"
                                        className={cn(
                                            'shrink-0',
                                            STATUS_STYLE[status],
                                        )}
                                    >
                                        {t(
                                            `market.state.${status}` as MessageKey,
                                        )}
                                    </Badge>
                                    {restore &&
                                        canRestore(it) &&
                                        (status === 'missing' ||
                                            status === 'submitted' ||
                                            status === 'modified') && (
                                            <RestoreButton
                                                extensionKey={
                                                    restore.extensionKey
                                                }
                                                language={restore.language}
                                                items={[it]}
                                                onRestored={restore.onRestored}
                                            />
                                        )}
                                </li>
                            );
                        })}
                    </ul>
                </div>
            ))}
        </div>
    );
}
