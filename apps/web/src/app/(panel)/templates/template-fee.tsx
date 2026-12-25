'use client';

import { useEffect, useState } from 'react';
import { Receipt } from 'lucide-react';
import { Spinner } from '@/components/ui/spinner';
import { useNumbers, useT } from '@/i18n/client';
import type { ActionResult, Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { type FeeQuery, templateFeeAction } from './fee-action';

/**
 * What Meta likely charges for one template message, from the same rates as
 * a campaign's forecast; without a rate it says so instead of guessing.
 */
export function TemplateFee({
    query,
    className,
}: {
    /** null while the recipient is not known yet. */
    query: FeeQuery | null;
    className?: string;
}) {
    const t = useT();
    const { amount } = useNumbers();
    const key = query ? JSON.stringify(query) : '';
    const [found, setFound] = useState<{
        key: string;
        r: ActionResult<Schemas['TemplateFee']>;
    } | null>(null);
    useEffect(() => {
        if (!key) return;
        let stale = false;
        const timer = setTimeout(async () => {
            const r = await templateFeeAction(JSON.parse(key) as FeeQuery);
            if (!stale) setFound({ key, r });
        }, 300);
        return () => {
            stale = true;
            clearTimeout(timer);
        };
    }, [key]);
    if (!key) return null;
    const r = found?.key === key ? found.r : undefined;
    const fee = r?.ok ? r.data : null;
    const reason = fee?.unknown_reason;
    return (
        <div
            role="status"
            data-testid="template-fee"
            data-status={fee?.status ?? (r ? 'unavailable' : 'loading')}
            className={cn('flex gap-2 text-sm', className)}
        >
            <Receipt
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                aria-hidden
            />
            <div className="min-w-0">
                <p>
                    <span className="text-muted-foreground">
                        {t('templates.fee.label')}
                    </span>{' '}
                    {!r ? (
                        <Spinner className="inline size-3.5" />
                    ) : (
                        <span className="font-medium tabular-nums">
                            {fee?.status === 'charged'
                                ? amount(fee.amount, fee.currency)
                                : fee?.status === 'free'
                                  ? t('templates.fee.free')
                                  : t('templates.fee.unknown')}
                        </span>
                    )}
                </p>
                {r && (
                    <p className="text-xs text-muted-foreground">
                        {reason
                            ? t(`templates.fee.reasons.${reason}`)
                            : fee
                              ? t('templates.fee.hint')
                              : r.ok
                                ? null
                                : r.message}
                    </p>
                )}
            </div>
        </div>
    );
}
