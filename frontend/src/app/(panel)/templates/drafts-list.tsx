'use client';

import { useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FilePen, Trash2 } from 'lucide-react';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { deleteTemplateDraftAction } from './actions';

/** Templates saved but not submitted (the sector guide's examples). */
export function TemplateDrafts({
    drafts,
    manage,
    hasAccounts,
}: {
    drafts: Schemas['TemplateDraft'][];
    manage: boolean;
    hasAccounts: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const [busy, start] = useTransition();
    if (drafts.length === 0) return null;
    const bodyOf = (d: Schemas['TemplateDraft']) => {
        const b = d.components.find((c) => c.type === 'BODY');
        return typeof b?.text === 'string' ? b.text : '';
    };
    return (
        <section
            className="space-y-3 rounded-2xl border border-dashed bg-card p-4"
            data-testid="template-drafts"
        >
            <div>
                <h2 className="flex items-center gap-2 font-semibold">
                    <FilePen className="size-4 text-primary" />
                    {t('guide.drafts.title')}
                    <Badge variant="secondary">{drafts.length}</Badge>
                </h2>
                <p className="text-sm text-muted-foreground">
                    {hasAccounts
                        ? t('guide.drafts.hint')
                        : t('guide.drafts.noAccount')}
                </p>
            </div>
            <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                {drafts.map((d) => (
                    <li
                        key={d.id}
                        className="flex flex-col gap-2 rounded-xl border bg-background/60 p-3 text-sm"
                    >
                        <div className="flex items-center gap-2">
                            <span className="min-w-0 flex-1 truncate font-mono text-xs font-medium">
                                {d.name}
                            </span>
                            <Badge variant="outline" className="font-normal">
                                {d.language}
                            </Badge>
                        </div>
                        <p className="line-clamp-2 text-xs text-muted-foreground">
                            {bodyOf(d)}
                        </p>
                        {manage && (
                            <div className="mt-auto flex gap-2">
                                {hasAccounts && (
                                    <Button asChild size="sm" variant="outline">
                                        <Link
                                            href={`/templates/new?draft=${d.id}`}
                                        >
                                            {t('guide.drafts.open')}
                                        </Link>
                                    </Button>
                                )}
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={busy}
                                    aria-label={t('guide.drafts.remove')}
                                    onClick={() =>
                                        start(async () => {
                                            const r =
                                                await deleteTemplateDraftAction(
                                                    d.id,
                                                );
                                            if (r.ok)
                                                notify({
                                                    ...r,
                                                    message: t(
                                                        'guide.drafts.removed',
                                                    ),
                                                });
                                            else notify(r);
                                            router.refresh();
                                        })
                                    }
                                >
                                    <Trash2 />
                                </Button>
                            </div>
                        )}
                    </li>
                ))}
            </ul>
        </section>
    );
}
