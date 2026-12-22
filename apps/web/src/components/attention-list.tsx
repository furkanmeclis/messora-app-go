'use client';

import Link from 'next/link';
import { CheckCircle2, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { AttentionItem, Tone } from '@/lib/home';
import { cn } from '@/lib/utils';

export type { AttentionItem } from '@/lib/home';

const DOT: Record<Tone, string> = {
    danger: 'bg-destructive',
    warning: 'bg-warning',
    info: 'bg-primary/60',
};

/**
 * What waits for someone, ranked by the caller (danger, warning, info): one
 * row per thing with a dot by tone, a sentence, a one-line detail and one
 * action. The first danger row's action is the primary button. While no
 * danger or warning row is left, a calm line says so above the info rows.
 * Used by the workspace home and the platform admin's "Today".
 */
export function AttentionList({
    rows,
    title,
    emptyTitle,
    emptyBody,
    dismiss,
}: {
    rows: AttentionItem[];
    title: string;
    emptyTitle: string;
    emptyBody: string;
    /** Rows the user may hide (on this device). */
    dismiss?: {
        keys: readonly string[];
        label: string;
        onDismiss: (key: string) => void;
    };
}) {
    const primary = rows.find((r) => r.tone === 'danger' && r.href)?.key;
    const calm = !rows.some((r) => r.tone !== 'info');
    return (
        <section aria-labelledby="attention-title" className="space-y-3">
            <h2 id="attention-title" className="font-medium">
                {title}
            </h2>
            <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
                {calm && (
                    <div
                        className={cn(
                            'flex items-start gap-3 px-4 py-5',
                            rows.length > 0 && 'border-b',
                        )}
                        data-testid="attention-empty"
                    >
                        <CheckCircle2
                            aria-hidden
                            className="mt-0.5 size-5 shrink-0 text-success"
                        />
                        <div className="min-w-0">
                            <p className="font-medium">{emptyTitle}</p>
                            <p className="text-sm text-muted-foreground">
                                {emptyBody}
                            </p>
                        </div>
                    </div>
                )}
                {rows.length > 0 && (
                    <ul className="divide-y">
                        {rows.map((r) => (
                            <li
                                key={r.key}
                                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
                                data-testid="attention-row"
                                data-tone={r.tone}
                                data-key={r.key}
                            >
                                <span
                                    aria-hidden
                                    className={cn(
                                        'size-2 shrink-0 self-start rounded-full',
                                        'mt-2',
                                        DOT[r.tone],
                                    )}
                                />
                                <div className="min-w-0 flex-1 basis-56">
                                    <p className="font-medium break-words">
                                        {r.title}
                                        {r.count && r.count > 1 ? (
                                            <Badge
                                                variant="secondary"
                                                className="ml-2 align-middle tabular-nums"
                                            >
                                                ×{r.count}
                                            </Badge>
                                        ) : null}
                                    </p>
                                    {r.detail && (
                                        <p className="text-sm break-words text-muted-foreground">
                                            {r.detail}
                                        </p>
                                    )}
                                </div>
                                <div className="ml-5 flex shrink-0 items-center gap-1 sm:ml-0">
                                    {r.href && r.action && (
                                        <Button
                                            asChild
                                            size="sm"
                                            variant={
                                                r.key === primary
                                                    ? 'default'
                                                    : 'outline'
                                            }
                                        >
                                            <Link href={r.href}>
                                                {r.action}
                                            </Link>
                                        </Button>
                                    )}
                                    {dismiss?.keys.includes(r.key) && (
                                        <Button
                                            size="icon-sm"
                                            variant="ghost"
                                            aria-label={dismiss.label}
                                            title={dismiss.label}
                                            onClick={() =>
                                                dismiss.onDismiss(r.key)
                                            }
                                        >
                                            <X />
                                        </Button>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </section>
    );
}
