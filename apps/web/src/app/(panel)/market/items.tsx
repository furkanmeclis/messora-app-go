'use client';

import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { byKind, itemHref } from '@/lib/market';
import type { Schemas } from '@/lib/types';

type Item = Schemas['InstalledExtensionItem'];

/** The items an installation created or reused, grouped by kind, linked. */
export function InstalledItems({ items }: { items: Item[] }) {
    const t = useT();
    return (
        <div className="space-y-3" data-testid="installed-items">
            {byKind(items).map(([kind, list]) => (
                <div key={kind}>
                    <p className="mb-1 text-xs font-medium text-muted-foreground">
                        {t(`market.items.${kind}` as MessageKey)}
                    </p>
                    <ul className="flex flex-wrap gap-1.5">
                        {list.map((it) => (
                            <li key={`${it.kind}-${it.key}`}>
                                {it.exists ? (
                                    <Link
                                        href={itemHref(it.kind, it.item_id)}
                                        className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs hover:bg-muted"
                                    >
                                        {it.name}
                                        {!it.created && (
                                            <span className="text-muted-foreground">
                                                ({t('market.install.reused')})
                                            </span>
                                        )}
                                        <ExternalLink className="size-3" />
                                    </Link>
                                ) : (
                                    <Badge
                                        variant="outline"
                                        className="text-muted-foreground line-through"
                                    >
                                        {it.name} ·{' '}
                                        {t('market.install.missing')}
                                    </Badge>
                                )}
                            </li>
                        ))}
                    </ul>
                </div>
            ))}
        </div>
    );
}
