import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requirePermission } from '@/lib/server/auth';
import { workspaceToday } from '@/lib/server/partner';
import { usageQuery, usageRange } from '@/lib/partner-panel';
import type { Schemas } from '@/lib/types';
import { UsageClient } from './usage-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('provider.usage.title') };
}

/** Usage: KPIs, the series by period and the breakdown per customer. */
export default async function PartnerUsagePage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    await requirePermission('partner.read');
    const sp = await searchParams;
    const range = usageRange(sp, await workspaceToday());
    // The breakdown lists every customer of the range (up to 1,000 here; the
    // CSV has them all).
    const first = await api<Schemas['PartnerUsage']>(
        `/partner/usage?${usageQuery(range, { limit: 200 })}`,
    );
    const customers = [...first.data.customers];
    let next = first.nextCursor;
    for (let i = 0; next && i < 4; i++) {
        const page = await api<Schemas['PartnerUsage']>(
            `/partner/usage?${usageQuery(range, { limit: 200, cursor: next })}`,
        );
        customers.push(...page.data.customers);
        next = page.nextCursor;
    }
    return (
        <UsageClient
            key={`${range.from}:${range.to}:${range.groupBy}`}
            usage={{ ...first.data, customers }}
            preset={range.preset}
        />
    );
}
