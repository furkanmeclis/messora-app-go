'use client';

import { useMoney } from '@/components/billing';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import type { Schemas } from '@/lib/types';

export type CodeLike = Pick<
    Schemas['PromoCodePreview'],
    | 'kind'
    | 'percent'
    | 'amount'
    | 'credits'
    | 'days'
    | 'feature'
    | 'duration'
    | 'extension_benefit'
> & {
    duration_periods?: number | null;
    periods_total?: number | null;
    /** The currency of amount (a preview is in the workspace's); USD by default. */
    currency?: Schemas['BillingCurrency'];
};

/** What a code gives, in a few words ("25% off for 3 billing periods"). */
export function useCodeSummary() {
    const t = useT();
    const money = useMoney();
    return (c: CodeLike) => {
        switch (c.kind) {
            case 'percent':
            case 'fixed': {
                const value =
                    c.kind === 'percent'
                        ? t('codes.summary.percent', {
                              percent: c.percent ?? '',
                          })
                        : t('codes.summary.fixed', {
                              amount: money(c.amount, c.currency ?? 'USD'),
                          });
                const n = c.duration_periods ?? c.periods_total;
                const span =
                    c.duration === 'repeating' && n
                        ? t('codes.summary.repeating', { n: String(n) })
                        : c.duration === 'forever'
                          ? t('codes.summary.forever')
                          : t('codes.summary.once');
                return `${value} ${span}`;
            }
            case 'ai_credits':
                return t('codes.summary.ai_credits', {
                    credits: String(c.credits ?? 0),
                });
            case 'message_balance':
                return t('codes.summary.message_balance', {
                    amount: money(c.amount, 'USD'),
                });
            case 'trial_days':
                return t('codes.summary.trial_days', {
                    days: String(c.days ?? 0),
                });
            case 'feature': {
                const name = t(
                    `plans.features.${c.feature}.name` as MessageKey,
                );
                return t('codes.summary.feature', {
                    feature: name.startsWith('plans.')
                        ? (c.feature ?? '')
                        : name,
                    days: String(c.days ?? 0),
                });
            }
            case 'extension': {
                const b = c.extension_benefit;
                if (!b) return '';
                const months = b.months ? String(b.months) : '';
                if (b.benefit === 'free') {
                    return months
                        ? t('codes.summary.extensionFree', {
                              extension: b.extension,
                              months,
                          })
                        : t('codes.summary.extensionForever', {
                              extension: b.extension,
                          });
                }
                const off =
                    b.benefit === 'percent'
                        ? t('codes.summary.extensionPercent', {
                              extension: b.extension,
                              percent: b.percent ?? '',
                          })
                        : t('codes.summary.extensionAmount', {
                              extension: b.extension,
                              amount: money(b.amount, 'USD'),
                          });
                return months
                    ? off + t('codes.summary.extensionMonths', { months })
                    : off;
            }
        }
    };
}
