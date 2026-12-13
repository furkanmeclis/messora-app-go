'use client';

import type { MetaErrorExplanation } from '@/lib/types';
import { useT } from '@/i18n/client';
import { cn } from '@/lib/utils';

/**
 * A Meta refusal in plain language: what happened, what to do and where to
 * do it, with Meta's own words and its trace ID folded away under
 * "Details" (for support).
 */
export function MetaExplanation({
    explanation: x,
    className,
}: {
    explanation: MetaErrorExplanation;
    className?: string;
}) {
    const t = useT();
    const hasDetails = x.raw !== '' || x.trace_id !== '' || x.code !== 0;
    return (
        <div
            className={cn('space-y-1.5', className)}
            data-testid="meta-explanation"
            data-key={x.key}
        >
            <p className="font-medium">{x.title}</p>
            <p>{x.what}</p>
            <p>{x.fix}</p>
            {x.field && (
                <p className="text-xs">
                    <span className="font-medium">
                        {t('channels.meta.explain.where')}:
                    </span>{' '}
                    {x.field}
                </p>
            )}
            {hasDetails && (
                <details className="text-xs opacity-80">
                    <summary className="cursor-pointer select-none">
                        {t('channels.meta.explain.details')}
                    </summary>
                    <dl className="mt-1 space-y-0.5">
                        {x.code !== 0 && (
                            <div>
                                <dt className="inline font-medium">
                                    {t('channels.meta.explain.code')}:
                                </dt>{' '}
                                <dd className="inline font-mono">
                                    {x.code}
                                    {x.subcode ? ` / ${x.subcode}` : ''}
                                </dd>
                            </div>
                        )}
                        {x.raw && (
                            <div>
                                <dt className="inline font-medium">
                                    {t('channels.meta.explain.raw')}:
                                </dt>{' '}
                                <dd className="inline break-words">{x.raw}</dd>
                            </div>
                        )}
                        {x.trace_id && (
                            <div>
                                <dt className="inline font-medium">
                                    {t('channels.meta.explain.trace')}:
                                </dt>{' '}
                                <dd className="inline font-mono break-all">
                                    {x.trace_id}
                                </dd>
                            </div>
                        )}
                    </dl>
                </details>
            )}
        </div>
    );
}
