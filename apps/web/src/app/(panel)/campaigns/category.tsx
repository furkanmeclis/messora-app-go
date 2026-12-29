'use client';

import { AlertTriangle } from 'lucide-react';
import type { Translate } from '@/i18n/translate';
import { useNumbers, useT } from '@/i18n/client';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Spinner } from '@/components/ui/spinner';
import type { CategoryRefusal } from '@/lib/campaign-category';

const CATEGORIES = ['MARKETING', 'UTILITY', 'AUTHENTICATION'] as const;

/** Meta's template category in the panel's language. */
export function categoryLabel(t: Translate, category: string): string {
    const k = CATEGORIES.find((x) => x === category.toUpperCase());
    return k ? t(`templates.categories.${k}`) : category;
}

/** The approved category and cost next to the current ones. */
export function CategoryFacts({
    before,
    now,
    currency,
    costBefore,
    cost,
    spent,
    remaining,
    eligible,
}: {
    before?: string | null;
    now: string;
    currency?: string;
    /** Decimals; null when they cannot be priced. */
    costBefore?: string | null;
    cost?: string | null;
    /** What Meta charged so far. */
    spent?: string;
    /** People without their message yet. */
    remaining?: number;
    eligible?: number;
}) {
    const t = useT();
    const { number, amount } = useNumbers();
    const money = (v: string | null | undefined) =>
        v == null ? t('campaigns.category.noCost') : amount(v, currency);
    const moved = !!before && before.toUpperCase() !== now.toUpperCase();
    const rows: [string, string, string][] = [
        [
            'category',
            t('campaigns.category.category'),
            moved
                ? `${categoryLabel(t, before)} → ${categoryLabel(t, now)}`
                : categoryLabel(t, now),
        ],
        ...(spent != null
            ? [
                  [
                      'spent',
                      t('campaigns.category.spent'),
                      amount(spent, currency),
                  ] as [string, string, string],
              ]
            : []),
        ...(remaining != null
            ? [
                  [
                      'remaining',
                      t('campaigns.category.remaining'),
                      number(remaining),
                  ] as [string, string, string],
              ]
            : []),
        ...(eligible != null
            ? [
                  [
                      'eligible',
                      t('campaigns.category.eligible'),
                      number(eligible),
                  ] as [string, string, string],
              ]
            : []),
        [
            'cost',
            remaining != null || spent != null
                ? t('campaigns.category.remainingCost')
                : t('campaigns.category.cost'),
            moved && costBefore != null
                ? `${money(costBefore)} → ${money(cost)}`
                : money(cost),
        ],
    ];
    return (
        <dl
            className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm"
            data-testid="category-facts"
        >
            {rows.map(([key, label, value]) => (
                <div key={key} className="contents">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd
                        className="text-right font-medium tabular-nums"
                        data-testid={`category-${key}`}
                    >
                        {value}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

/** What going on in the marketing category means for the people left. */
export function MarketingRules({ now }: { now: string }) {
    const t = useT();
    if (now.toUpperCase() !== 'MARKETING') return null;
    return <p>{t('campaigns.category.marketingRules')}</p>;
}

/** Meta moved the template: shows both and asks again before sending. */
export function CategoryConfirm({
    refusal,
    pending,
    onConfirm,
    onClose,
}: {
    refusal: CategoryRefusal | null;
    pending: boolean;
    onConfirm: (category: string) => void;
    onClose: () => void;
}) {
    const t = useT();
    return (
        <AlertDialog
            open={refusal !== null}
            onOpenChange={(o) => {
                if (!o) onClose();
            }}
        >
            <AlertDialogContent data-testid="category-confirm">
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {t('campaigns.category.confirmTitle')}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {t('campaigns.category.confirmBody')}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                {refusal && (
                    <div className="space-y-3 text-sm">
                        <CategoryFacts
                            before={refusal.approved}
                            now={refusal.current}
                            currency={refusal.currency}
                            costBefore={refusal.approvedCost}
                            cost={refusal.currentCost}
                            eligible={refusal.eligible}
                        />
                        <MarketingRules now={refusal.current} />
                    </div>
                )}
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={pending}>
                        {t('campaigns.dashboard.keepAsIs')}
                    </AlertDialogCancel>
                    <AlertDialogAction
                        disabled={pending}
                        onClick={(e) => {
                            e.preventDefault();
                            if (refusal) onConfirm(refusal.current);
                        }}
                        data-testid="category-confirm-send"
                    >
                        {pending && <Spinner />}{' '}
                        {t('campaigns.category.confirm', {
                            category: refusal
                                ? categoryLabel(t, refusal.current)
                                : '',
                        })}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

/** The template's category moved away from the approved one (resume). */
export function CategoryWarning({ children }: { children: React.ReactNode }) {
    const t = useT();
    return (
        <Alert data-testid="category-warning">
            <AlertTriangle />
            <AlertTitle>{t('campaigns.category.confirmTitle')}</AlertTitle>
            <AlertDescription className="space-y-2">
                {children}
            </AlertDescription>
        </Alert>
    );
}
