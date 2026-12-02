import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getT } from '@/i18n/server';
import { api, ApiError } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import { workspaceToday } from '@/lib/server/partner';
import { monthStart } from '@/lib/partner-panel';
import type { Schemas } from '@/lib/types';
import { CustomerDetail } from './customer-client';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function generateMetadata({
    params,
}: {
    params: Promise<{ id: string }>;
}): Promise<Metadata> {
    const { id } = await params;
    const t = await getT();
    if (!UUID.test(id)) return { title: t('provider.customers.title') };
    const c = await api<Schemas['PartnerCustomer']>(`/partner/customers/${id}`)
        .then((r) => r.data)
        .catch(() => null);
    return { title: c?.display_name ?? t('provider.customers.title') };
}

/** One sub-customer: profile, credits, sends and opt-outs. */
export default async function PartnerCustomerPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const me = await requirePermission('partner.read');
    const { id } = await params;
    if (!UUID.test(id)) notFound();
    const today = await workspaceToday();
    let customer: Schemas['PartnerCustomer'];
    try {
        customer = (
            await api<Schemas['PartnerCustomer']>(`/partner/customers/${id}`)
        ).data;
    } catch (err) {
        if (err instanceof ApiError && err.status === 404) notFound();
        throw err;
    }
    const month = new URLSearchParams({
        customer_id: id,
        from: monthStart(today),
        to: today,
        group_by: 'month',
    });
    const [statement, usage, sends, optOuts, settings] = await Promise.all([
        api<Schemas['PartnerCreditStatement']>(
            `/partner/customers/${id}/credits?limit=50`,
        ),
        api<Schemas['PartnerUsage']>(`/partner/usage?${month}`).then(
            (r) => r.data,
        ),
        api<Schemas['PartnerMessage'][]>(
            `/partner/messages?customer_id=${id}&limit=50`,
        ),
        // The customer's own opt-outs and the number-wide ones (a stop
        // word), which block this customer too.
        Promise.all([
            api<Schemas['PartnerOptOut'][]>(
                `/partner/opt-outs?customer_id=${id}&limit=200`,
            ),
            api<Schemas['PartnerOptOut'][]>(
                '/partner/opt-outs?scope=global&limit=200',
            ),
        ]).then(([own, global]) => [...own.data, ...global.data]),
        api<Schemas['PartnerSettings']>('/partner/settings').then(
            (r) => r.data,
        ),
    ]);
    return (
        <CustomerDetail
            key={customer.updated_at}
            customer={customer}
            statement={statement.data}
            entriesCursor={statement.nextCursor}
            month={usage.customers[0] ?? null}
            sends={sends.data}
            sendsCursor={sends.nextCursor}
            optOuts={optOuts}
            defaultThreshold={settings.credit_low_threshold ?? null}
            today={today}
            manage={can(me, 'partner.manage')}
        />
    );
}
