import type { Metadata } from 'next';
import { CreditCard } from 'lucide-react';
import { getT } from '@/i18n/server';
import { inDayRange } from '@/lib/admin-days';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminListPage } from '../list-page';
import { apiQuery } from '../table-params';
import { CardPaymentsTable } from './card-payments-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('cards.admin.payments.title') };
}

const STATUSES = ['pending', 'paid', 'failed'] as const;

/** Card payments of every company, with refunds. */
export default async function CardPaymentsPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const sp = await searchParams;
    const status = STATUSES.find((s) => s === sp.status);
    const q = apiQuery(sp, ['tenant_id'], { status });
    const [t, all] = await Promise.all([
        getT(),
        papi<Schemas['CardPayment'][]>(
            `/platform/billing/card-payments?${q}`,
        ).then((r) => r.data),
    ]);
    // The API has no date filter: the range (Istanbul days) applies to the
    // loaded list.
    const from = sp.from ?? '';
    const to = sp.to ?? '';
    const rows = all.filter((r) => inDayRange(r.created_at, from, to));
    return (
        <AdminListPage
            icon={<CreditCard />}
            title={t('cards.admin.payments.title')}
            description={t('cards.admin.payments.description')}
            filters={{
                chips: {
                    allLabel: t('cards.admin.payments.all'),
                    chips: STATUSES.map((s) => ({
                        value: s,
                        label: t(`cards.admin.payments.status.${s}`),
                        tone:
                            s === 'paid'
                                ? 'good'
                                : s === 'failed'
                                  ? 'bad'
                                  : 'warn',
                    })),
                },
                dateRange: true,
                selectParams: ['tenant_id'],
            }}
        >
            <CardPaymentsTable
                key={q.toString() + from + to}
                rows={rows}
                filtered={!!(status || sp.tenant_id || from || to)}
            />
        </AdminListPage>
    );
}
