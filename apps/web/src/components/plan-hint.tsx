'use client';

import { inSentence } from '@/i18n/text';
import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useT } from '@/i18n/client';
import type { MessageKey, Translate } from '@/i18n/translate';
import {
    extensionTextKey,
    PLAN_PAGE,
    planError,
    type PlanFeature,
} from '@/lib/plan';
import { lockFor, marketHref } from '@/lib/feature-gates';
import { BILLING_PAGE, isBillingError } from '@/lib/billing';

type ApiErrorLike = {
    code?: string;
    message?: string;
    details?: {
        field?: string | null;
        code?: string | null;
        message?: string | null;
    }[];
};

function label(t: Translate, key: string, fallback: string): string {
    const v = t(key as MessageKey);
    return v === key ? fallback : v;
}

/**
 * The friendly text of a plan error (limit reached, feature not in the
 * plan) from an API error body; null for other errors.
 */
export function planErrorText(
    t: Translate,
    e: ApiErrorLike | null | undefined,
): string | null {
    const p = planError(e?.code, e?.details);
    if (!p) return null;
    if (p.kind === 'extension') {
        // The extension's state says what to do: install it, get it with
        // the plan, resume it, or activate what it needs.
        const feature = p.feature
            ? label(t, `plans.features.${p.feature}.name`, p.feature)
            : p.extension;
        return t(extensionTextKey(p.state) as MessageKey, {
            feature,
            extension: p.extension,
        });
    }
    if (p.kind === 'feature') {
        return t('plans.upgrade.hint', {
            feature: label(t, `plans.features.${p.feature}.name`, p.feature),
        });
    }
    const resource = inSentence(
        label(t, `plans.resources.${p.resource}`, p.resource),
    );
    if (p.limit !== null && p.current !== null) {
        const text = t('plans.upgrade.limit', {
            limit: p.limit,
            current: p.current,
            resource,
        });
        return p.added
            ? `${text} ${t('plans.upgrade.limitAdded', { added: p.added })}`
            : text;
    }
    return t('plans.upgrade.limitShort', { resource });
}

/**
 * Shows an API error body as a toast; plan errors get a friendly text and
 * a "see plans" action.
 */
export function toastApiError(
    t: Translate,
    e: ApiErrorLike | null | undefined,
    fallback: string,
) {
    const text = planErrorText(t, e);
    if (text) {
        // An inactive extension is installed in the Market; the rest is a
        // plan matter.
        const p = planError(e?.code, e?.details);
        const market =
            p?.kind === 'extension' && p.extension
                ? marketHref(p.extension)
                : null;
        toast.error(text, {
            action: {
                label: market
                    ? t('plans.upgrade.market')
                    : t('plans.upgrade.link'),
                onClick: () => window.location.assign(market ?? PLAN_PAGE),
            },
        });
        return;
    }
    if (isBillingError(e?.code)) {
        toast.error(label(t, `errors.${e?.code}`, e?.message ?? fallback), {
            action: {
                label: t('billing.banner.link'),
                onClick: () => window.location.assign(BILLING_PAGE),
            },
        });
        return;
    }
    toast.error(e?.message ?? fallback);
}

/** An inline note that a feature is not part of the plan. */
export function UpgradeHint({
    feature,
    states,
    children,
    testId,
}: {
    feature?: PlanFeature;
    /** The built-in extensions' states (/me tenant.plan.extensions). */
    states?: Record<string, string> | null;
    children?: React.ReactNode;
    testId?: string;
}) {
    const t = useT();
    // A feature that became a Market extension is installed (bought,
    // resumed) there, with a text for its state; the plan's own text
    // (children) is for the features that stay in plans.
    const lock = feature ? lockFor(feature, states) : null;
    if (lock?.market) {
        return (
            <Alert data-testid={testId ?? 'upgrade-hint'}>
                <Sparkles />
                <AlertTitle>{t('plans.upgrade.marketTitle')}</AlertTitle>
                <AlertDescription>
                    <p>{t(lock.text as MessageKey)}</p>
                    <Link
                        href={lock.href}
                        data-testid="upgrade-hint-market"
                        className="font-medium text-primary underline-offset-4 hover:underline"
                    >
                        {t(lock.label as MessageKey)}
                    </Link>
                </AlertDescription>
            </Alert>
        );
    }
    return (
        <Alert data-testid={testId ?? 'upgrade-hint'}>
            <Sparkles />
            <AlertTitle>{t('plans.upgrade.title')}</AlertTitle>
            <AlertDescription>
                <p>
                    {children ??
                        (feature &&
                            t('plans.upgrade.hint', {
                                feature: t(`plans.features.${feature}.name`),
                            }))}
                </p>
                <Link
                    href={PLAN_PAGE}
                    className="font-medium text-primary underline-offset-4 hover:underline"
                >
                    {t('plans.upgrade.link')}
                </Link>
            </AlertDescription>
        </Alert>
    );
}
