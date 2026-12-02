import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import { workspaceToday } from '@/lib/server/partner';
import { monthStart, usageQuery } from '@/lib/partner-panel';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { CreateCustomerDialog, CustomersTable } from './customers-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('provider.customers.title') };
}

/** My customers: every sub-customer with its balance and this month's sends. */
export default async function PartnerCustomersPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const me = await requirePermission('partner.read');
    const sp = await searchParams;
    const today = await workspaceToday();
    const q = (sp.q ?? '').trim().slice(0, 100);
    const status =
        sp.status === 'active' || sp.status === 'suspended' ? sp.status : '';
    const query = usageQuery(
        { from: monthStart(today), to: today, groupBy: 'month' },
        { q, status, limit: 50 },
    );
    const [t, first, settings] = await Promise.all([
        getT(),
        api<Schemas['PartnerUsage']>(`/partner/usage?${query}`),
        api<Schemas['PartnerSettings']>('/partner/settings').then(
            (r) => r.data,
        ),
    ]);
    return (
        <>
            <PageHeading
                title={t('provider.customers.title')}
                description={t('provider.customers.description')}
                actions={
                    can(me, 'partner.manage') ? (
                        <CreateCustomerDialog />
                    ) : undefined
                }
            />
            <CustomersTable
                key={query}
                query={query}
                initial={first.data.customers}
                initialCursor={first.nextCursor}
                total={first.data.customers_total}
                q={q}
                status={status}
                threshold={settings.credit_low_threshold ?? null}
            />
        </>
    );
}
