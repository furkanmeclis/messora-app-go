'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { useNumbers, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { itemKey } from '@/lib/routines';
import type { Schemas } from '@/lib/types';

/**
 * A summary: the server's figures, each with the list behind it, and what Ora
 * says about them.
 */
export function NightSummary({ s }: { s: Schemas['AssistantNightSummary'] }) {
    const t = useT();
    const date = useFormatDateTime();
    const { number } = useNumbers();
    const reason = (r: string) => {
        const key = `inbox.ai.reasons.${r}` as MessageKey;
        const words = t(key);
        return words === key ? r.replaceAll('_', ' ') : words;
    };
    return (
        <div className="space-y-4" data-testid="night-summary">
            <p className="text-sm text-muted-foreground">
                {t('routines.summary.period', {
                    from: date(s.from),
                    to: date(s.to),
                })}
            </p>
            <ul className="divide-y rounded-xl border">
                {s.items.map((x) => {
                    const key = itemKey(x.key);
                    if (!key) return null;
                    const more =
                        x.conversations !== undefined
                            ? t('routines.summary.conversations', {
                                  count: x.conversations,
                              })
                            : x.since
                              ? t('routines.summary.since', {
                                    when: date(x.since),
                                })
                              : null;
                    return (
                        <li key={x.key}>
                            <Link
                                href={x.link}
                                data-testid={`summary-${x.key}`}
                                className="flex items-center gap-3 px-3 py-2.5 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                            >
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-medium">
                                        {t(key)}
                                    </span>
                                    {more && (
                                        <span className="block text-xs text-muted-foreground">
                                            {more}
                                        </span>
                                    )}
                                </span>
                                <span className="text-lg font-semibold tabular-nums">
                                    {number(x.count)}
                                </span>
                                <ChevronRight
                                    aria-hidden
                                    className="size-4 shrink-0 text-muted-foreground"
                                />
                            </Link>
                        </li>
                    );
                })}
            </ul>
            {s.comment && (
                <section className="rounded-xl bg-muted/50 p-3">
                    <h3 className="mb-1 text-xs font-medium text-muted-foreground">
                        {t('routines.summary.comment')}
                    </h3>
                    <p className="text-sm">{s.comment}</p>
                </section>
            )}
            {s.reasons.length > 0 && (
                <section>
                    <h3 className="mb-1 text-sm font-medium">
                        {t('routines.summary.reasons')}
                    </h3>
                    <ul className="space-y-1 text-sm">
                        {s.reasons.map((r) => (
                            <li
                                key={r.reason}
                                className="flex justify-between gap-4"
                            >
                                <span>{reason(r.reason)}</span>
                                <span className="tabular-nums">
                                    {number(r.count)}
                                </span>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            {s.questions.length > 0 && (
                <section>
                    <h3 className="mb-1 text-sm font-medium">
                        {t('routines.summary.questions')}
                    </h3>
                    <ul className="space-y-1 text-sm">
                        {s.questions.map((q) => (
                            <li
                                key={q.question}
                                className="flex justify-between gap-4"
                            >
                                <span className="min-w-0 break-words">
                                    {q.question}
                                </span>
                                <span className="shrink-0 text-muted-foreground">
                                    {t('routines.summary.asked', {
                                        count: q.asked,
                                    })}
                                </span>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            {s.comment && (
                <p className="text-xs text-muted-foreground">
                    {t('routines.summary.counted')}
                </p>
            )}
        </div>
    );
}
