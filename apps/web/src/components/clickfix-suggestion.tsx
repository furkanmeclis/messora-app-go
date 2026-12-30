'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, X } from 'lucide-react';
import { ClickfixMark } from '@/components/clickfix-logo';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import { maySuggest, putAway } from '@/lib/suggestion';

/**
 * Suggests the ClickFix connection: a card on the Market page, one line in
 * the API and webhook settings. The page renders it only for members who
 * can install extensions and while the extension is not installed
 * (lib/server/clickfix.ts); put away, it stays away for 90 days.
 */
export function ClickfixSuggestion({
    userId,
    variant,
}: {
    userId: string;
    variant: 'card' | 'line';
}) {
    const t = useT();
    const [shown, setShown] = useState(false);
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- what was put away is known in the browser only
        setShown(maySuggest(localStorage, 'clickfix', userId, Date.now()));
    }, [userId]);
    if (!shown) return null;
    const dismiss = (
        <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            className="shrink-0"
            aria-label={t('clickfix.suggest.dismiss')}
            title={t('clickfix.suggest.dismiss')}
            onClick={() => {
                putAway(localStorage, 'clickfix', userId, Date.now());
                setShown(false);
            }}
        >
            <X />
        </Button>
    );
    if (variant === 'line')
        return (
            <aside
                className="mt-6 flex items-center gap-3 text-sm text-muted-foreground"
                data-testid="clickfix-suggestion"
            >
                <ClickfixMark className="size-5" />
                <p className="min-w-0 flex-1">
                    {t('clickfix.suggest.line')} {t('clickfix.suggest.price')}{' '}
                    <Link
                        href="/market/clickfix"
                        className="font-medium text-foreground underline underline-offset-4"
                    >
                        {t('clickfix.suggest.open')}
                    </Link>
                </p>
                {dismiss}
            </aside>
        );
    return (
        <aside
            className="mb-6 flex items-start gap-4 rounded-xl border bg-card p-4"
            aria-labelledby="clickfix-suggestion-title"
            data-testid="clickfix-suggestion"
        >
            <ClickfixMark className="size-10" />
            <div className="min-w-0 flex-1 space-y-1">
                <h2
                    id="clickfix-suggestion-title"
                    className="text-sm font-semibold"
                >
                    {t('clickfix.suggest.title')}
                </h2>
                <p className="text-sm text-pretty text-muted-foreground">
                    {t('clickfix.connect.about')} {t('clickfix.suggest.price')}
                </p>
                <Button asChild size="sm" variant="outline" className="mt-2">
                    <Link href="/market/clickfix">
                        {t('clickfix.suggest.open')} <ArrowRight />
                    </Link>
                </Button>
            </div>
            {dismiss}
        </aside>
    );
}
