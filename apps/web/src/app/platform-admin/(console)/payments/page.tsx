import type { Metadata } from 'next';
import { Landmark } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminListPage } from '../list-page';
import { apiQuery } from '../table-params';
import { PaymentsClient, TransferEntry } from './payments-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('billing.admin.payments.title') };
}

const STATUSES = ['unmatched', 'matched', 'ignored'] as const;

/** The payments inbox: incoming bank transfers and their matches. */
export default async function PaymentsPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const sp = await searchParams;
    const raw = sp.status;
    const status = (STATUSES as readonly string[]).includes(raw ?? '')
        ? raw
        : raw === 'all'
          ? undefined
          : 'unmatched';
    const [t, transfers] = await Promise.all([
        getT(),
        papi<Schemas['BankTransfer'][]>(
            `/platform/billing/transfers?${apiQuery(sp, ['q', 'from', 'to'], { status })}`,
        ).then((r) => r.data),
    ]);
    return (
        <AdminListPage
            icon={<Landmark />}
            title={t('billing.admin.payments.title')}
            description={t('billing.admin.payments.description')}
            intro={<TransferEntry />}
            filters={{
                search: { placeholder: t('admin.payments.search') },
                chips: {
                    allLabel: t('billing.admin.payments.filter.all'),
                    allValue: 'all',
                    fallback: 'unmatched',
                    chips: STATUSES.map((s) => ({
                        value: s,
                        label: t(`billing.admin.payments.filter.${s}`),
                        tone:
                            s === 'unmatched'
                                ? 'warn'
                                : s === 'matched'
                                  ? 'good'
                                  : 'muted',
                    })),
                },
                dateRange: true,
            }}
        >
            <PaymentsClient transfers={transfers} />
        </AdminListPage>
    );
}
