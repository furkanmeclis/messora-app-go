'use client';

import { useFormatDate } from '@/components/display-preferences';
import { usePlanName } from '@/components/plan-usage';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { CopyId } from './company-ui';
import { TenantRegion } from './tenant-region';

/** The line under the company's name: address, plan, age, size. */
export function CompanyFacts({
    tenant,
    plan,
}: {
    tenant: Schemas['PlatformTenantDetail'];
    plan: Schemas['PlanOverview'] | null;
}) {
    const t = useT();
    const date = useFormatDate();
    const name = usePlanName();
    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
            <span className="flex items-center font-mono text-xs">
                {tenant.primary_host ?? tenant.slug}
                <CopyId id={tenant.id} />
            </span>
            <TenantRegion tenant={tenant} />
            {plan && <span>{name(plan)}</span>}
            <span>
                {t('company.header.members', { count: tenant.member_count })}
            </span>
            <span suppressHydrationWarning>
                {t('company.header.since', { date: date(tenant.created_at) })}
            </span>
        </div>
    );
}
