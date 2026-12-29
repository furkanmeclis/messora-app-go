import type { Schemas } from '@/api/client';
import { ApiError } from '@/api/errors';
import type { Translate } from '@/i18n/translate';

import { count, money } from './model';

const CATEGORIES = ['MARKETING', 'UTILITY', 'AUTHENTICATION'] as const;

/** Meta's template category in the app's language. */
export function categoryLabel(t: Translate, category: string): string {
    const known = CATEGORIES.find((x) => x === category.toUpperCase());
    return known ? t(`templates.categories.${known}`) : category;
}

/** A start refused because Meta moved the template to another category. */
export type CategoryRefusal = {
    approved: string;
    current: string;
    approvedCost?: string;
    currentCost?: string;
    currency: string;
    eligible?: string;
};

export function categoryRefusal(err: unknown): CategoryRefusal | null {
    if (!(err instanceof ApiError) || err.code !== 'TEMPLATE_CATEGORY_CHANGED')
        return null;
    const current = err.detail('current_category')?.message;
    if (!current) return null;
    return {
        approved: err.detail('approved_category')?.message ?? '',
        current,
        approvedCost: err.detail('approved_cost')?.message,
        currentCost: err.detail('current_cost')?.message,
        currency: err.detail('currency')?.message ?? '',
        eligible: err.detail('eligible')?.message,
    };
}

function cost(
    t: Translate,
    v: string | null | undefined,
    currency: string,
    intl: string,
) {
    return v == null
        ? t('campaigns.category.noCost')
        : money(v, currency, intl);
}

/** Both categories and costs, before a start is confirmed again. */
export function refusalText(
    t: Translate,
    r: CategoryRefusal,
    intl: string,
): string {
    return [
        t('campaigns.category.moved', {
            from: categoryLabel(t, r.approved),
            to: categoryLabel(t, r.current),
        }),
        t('campaigns.category.cost', {
            from: cost(t, r.approvedCost, r.currency, intl),
            to: cost(t, r.currentCost, r.currency, intl),
        }),
        ...(r.eligible
            ? [
                  t('campaigns.category.eligible', {
                      count: count(Number(r.eligible), intl),
                  }),
              ]
            : []),
        ...(r.current === 'MARKETING'
            ? [t('campaigns.category.marketingRules')]
            : []),
    ].join('\n');
}

/** Why the campaign waits for a decision and what going on costs. */
export function changeText(
    t: Translate,
    c: Schemas['CampaignCategoryChange'],
    intl: string,
): string {
    const lines = [
        t('campaigns.category.moved', {
            from: categoryLabel(t, c.approved_category),
            to: categoryLabel(t, c.current_category),
        }),
    ];
    if (c.ready) {
        const currency = c.currency ?? '';
        lines.push(
            t('campaigns.category.spent', {
                amount: cost(t, c.spent, currency, intl),
            }),
            t('campaigns.category.remaining', {
                count: count(c.remaining, intl),
            }),
            t('campaigns.category.eligible', {
                count: count(c.eligible, intl),
            }),
            t('campaigns.category.remainingCost', {
                from: cost(t, c.remaining_cost_before, currency, intl),
                to: cost(t, c.remaining_cost, currency, intl),
            }),
        );
    }
    if (c.current_category === 'MARKETING')
        lines.push(t('campaigns.category.marketingRules'));
    return lines.join('\n');
}
