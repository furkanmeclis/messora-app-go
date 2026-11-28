'use client';

import { Users } from 'lucide-react';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';

/**
 * The plan's contact tiers (contact ranges with price multipliers). Phase
 * 18 P1 replaces this placeholder with the tier editor; the plan editor
 * renders it in its "Contact tiers" tab and passes the plan (null while a
 * new plan is not saved yet).
 */
export function ContactTiers({
    plan,
}: {
    plan: Schemas['PlatformPlan'] | null;
}) {
    const t = useT();
    return (
        <div
            className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-12 text-center"
            data-testid="contact-tiers-slot"
            data-plan={plan?.key ?? ''}
        >
            <span className="flex size-11 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                <Users className="size-5" />
            </span>
            <p className="font-medium">{t('admin.plans.tiers.title')}</p>
            <p className="max-w-md text-sm text-muted-foreground">
                {t('admin.plans.tiers.placeholder')}
            </p>
        </div>
    );
}
