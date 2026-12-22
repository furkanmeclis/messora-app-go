import type { Metadata } from 'next';
import { ReceiptText } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminListPage } from '../list-page';
import { apiQuery } from '../table-params';
import { InvoicesTable } from './invoices-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('billing.admin.invoices.title') };
}

const STATUSES = ['pending', 'issued'] as const;

/** Invoice records of every company: record the official invoice. */
export default async function InvoicesPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const sp = await searchParams;
    const status =
        STATUSES.find((s) => s === sp.status) ??
        (sp.status === 'all' ? undefined : 'pending');
    const q = apiQuery(sp, ['q', 'tenant_id', 'from', 'to'], { status });
    const [t, rows] = await Promise.all([
        getT(),
        papi<Schemas['Invoice'][]>(`/platform/billing/invoices?${q}`).then(
            (r) => r.data,
        ),
    ]);
    return (
        <AdminListPage
            icon={<ReceiptText />}
            title={t('billing.admin.invoices.title')}
            description={t('billing.admin.invoices.description')}
            filters={{
                search: { placeholder: t('admin.invoices.search') },
                chips: {
                    allLabel: t('billing.admin.invoices.all'),
                    allValue: 'all',
                    fallback: 'pending',
                    chips: STATUSES.map((s) => ({
                        value: s,
                        label: t(`billing.docs.invoiceState.${s}`),
                        tone: s === 'issued' ? 'good' : 'warn',
                    })),
                },
                dateRange: true,
                selectParams: ['tenant_id'],
            }}
        >
            <InvoicesTable key={q.toString()} rows={rows} />
        </AdminListPage>
    );
}
