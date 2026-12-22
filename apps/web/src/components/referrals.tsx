'use client';

import { useMoney } from '@/components/billing';
import { useCodeSummary } from '@/components/promo-codes';
import { Badge } from '@/components/ui/badge';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';

/** What a referral reward gives, in a few words ("1 month free"). */
export function useRewardSummary() {
    const t = useT();
    const money = useMoney();
    const code = useCodeSummary();
    return (r: Schemas['ReferralReward']) => {
        switch (r.kind) {
            case 'ai_credits':
                return t('referrals.summary.ai_credits', {
                    credits: String(r.credits ?? 0),
                });
            case 'message_balance':
                return t('referrals.summary.message_balance', {
                    amount: money(r.balance, 'USD'),
                });
            case 'trial_days':
                return t('referrals.summary.trial_days', {
                    days: String(r.days ?? 0),
                });
            case 'feature': {
                const name = t(
                    `plans.features.${r.feature}.name` as MessageKey,
                );
                return t('referrals.summary.feature', {
                    feature: name.startsWith('plans.')
                        ? (r.feature ?? '')
                        : name,
                    days: String(r.days ?? 0),
                });
            }
            case 'period_extension':
                if (r.months)
                    return t(
                        r.months === 1
                            ? 'referrals.summary.months'
                            : 'referrals.summary.monthsMany',
                        { n: String(r.months) },
                    );
                return t('referrals.summary.days', {
                    n: String(r.days ?? 0),
                });
            case 'extension':
                return code({
                    kind: 'extension',
                    percent: null,
                    amount: null,
                    credits: null,
                    days: null,
                    feature: null,
                    duration: null,
                    extension_benefit: r.extension_benefit,
                });
        }
    };
}

/** The invited company's first-purchase discount ("10% off for the first period"). */
export function useDiscountSummary() {
    const code = useCodeSummary();
    return (d: Schemas['ReferralDiscount']) =>
        code({
            kind: d.percent ? 'percent' : 'fixed',
            percent: d.percent,
            amount: d.amount,
            credits: null,
            days: null,
            feature: null,
            duration: d.duration,
            duration_periods: d.duration_periods,
        }) ?? '';
}

const TONE: Record<string, string> = {
    signed_up: 'text-muted-foreground',
    on_hold: 'border-warning/50 bg-warning/10 text-warning',
    review: 'border-warning/50 bg-warning/10 text-warning',
    qualified: 'border-success/40 bg-success/10 text-success',
    rejected: 'border-destructive/40 bg-destructive/10 text-destructive',
    cancelled: 'text-muted-foreground',
    revoked: 'border-destructive/40 bg-destructive/10 text-destructive',
    pending: 'border-warning/50 bg-warning/10 text-warning',
    granted: 'border-success/40 bg-success/10 text-success',
};

/** A referral's status. */
export function ReferralStatusBadge({
    status,
}: {
    status: Schemas['ReferralStatus'];
}) {
    const t = useT();
    return (
        <Badge
            variant="outline"
            className={cn(TONE[status])}
            data-testid="referral-status"
            data-status={status}
        >
            {t(`referrals.statuses.${status}` as MessageKey)}
        </Badge>
    );
}

/** A referral reward's status. */
export function RewardStatusBadge({
    status,
}: {
    status: Schemas['ReferralRewardStatus'];
}) {
    const t = useT();
    return (
        <Badge
            variant="outline"
            className={cn(TONE[status])}
            data-testid="reward-status"
            data-status={status}
        >
            {t(`referrals.rewards.statuses.${status}` as MessageKey)}
        </Badge>
    );
}
