'use client';

import { OctagonAlert, TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import type { Numbers } from '@/i18n/numbers';
import type { Translate } from '@/i18n/translate';
import {
    protectionRule,
    ruleMessage,
    type ProtectionDetail,
} from '@/lib/campaign-protection';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { metaValueLabel } from './campaign-ui';

/** A percentage from the API (12.5) in the panel's language. */
export const pct = (numbers: Numbers, v: unknown) =>
    numbers.percent(v == null ? null : Number(v) / 100, 2);

/** Which rule stopped a campaign, with its numbers. */
export function ruleText(
    t: Translate,
    numbers: Numbers,
    detail: ProtectionDetail | null | undefined,
): string | null {
    const key = ruleMessage(detail);
    if (!key) return null;
    const n = (v: unknown) => numbers.number(v == null ? null : Number(v));
    return t(`analytics.spam.rules.${key}`, {
        event: String(detail?.event ?? '').replaceAll('_', ' '),
        count: n(detail?.count),
        attempts: n(detail?.attempts),
        rate: pct(numbers, detail?.rate_pct),
        threshold: pct(numbers, detail?.threshold_pct),
        quality: metaValueLabel(t, detail?.quality),
        from: metaValueLabel(t, detail?.from),
        status: metaValueLabel(t, detail?.status),
    });
}

/** What to do about it. */
export function ruleAdvice(
    t: Translate,
    detail: ProtectionDetail | null | undefined,
): string | null {
    const rule = protectionRule(detail);
    if (!rule) return null;
    return t(
        `analytics.spam.advice.${rule === 'ecosystem_rate' ? 'deferred_rate' : rule}`,
    );
}

/** Every signal at the moment of a stop (absent on older pauses). */
export function totalsText(
    t: Translate,
    numbers: Numbers,
    detail: ProtectionDetail | null | undefined,
): string | null {
    const v = detail?.totals as Record<string, number> | undefined;
    if (!v) return null;
    return t('analytics.spam.totals', {
        attempts: numbers.number(v.attempts),
        deferred: numbers.number(v.deferred),
        marketingOff: numbers.number(v.marketing_off),
        optedOut: numbers.number(v.opted_out),
    });
}

/** This campaign's rate next to the earlier campaigns', or why there is none. */
export function historyText(
    t: Translate,
    numbers: Numbers,
    health: Pick<Schemas['CampaignHealth'], 'history' | 'totals'>,
    key: 'deferred' | 'marketing_off' | 'opted_out',
): string {
    const { history: h, totals } = health;
    if (!h.enough || !h.totals)
        return t('analytics.health.noHistory', {
            needed: h.needed,
            campaigns: h.campaigns,
        });
    return t('analytics.health.history', {
        rate: pct(numbers, totals[key].rate_pct),
        campaigns: h.campaigns,
        average: pct(numbers, h.totals[key].rate_pct),
    });
}

/** A danger sign in red, a warning in amber: never told apart by colour only. */
export function ProtectionAlert({
    severity,
    title,
    className,
    children,
    ...props
}: {
    severity: 'danger' | 'warning';
    title?: string;
    children: React.ReactNode;
} & React.ComponentProps<'div'>) {
    const danger = severity === 'danger';
    return (
        <Alert
            variant={danger ? 'destructive' : 'default'}
            className={cn(
                danger
                    ? 'border-destructive/50 bg-destructive/5'
                    : 'border-warning/50 bg-warning/10 *:[svg]:text-warning',
                className,
            )}
            data-severity={severity}
            {...props}
        >
            {danger ? <OctagonAlert /> : <TriangleAlert />}
            {title && <AlertTitle>{title}</AlertTitle>}
            <AlertDescription
                className={cn(
                    'space-y-1.5 [&_p:not(:last-child)]:mb-0',
                    !title && 'col-start-2',
                )}
            >
                {children}
            </AlertDescription>
        </Alert>
    );
}
