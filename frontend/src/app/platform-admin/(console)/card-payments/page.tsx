import type { Metadata } from 'next';
import { CreditCard } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../heading';
import { CardPaymentsTable } from './card-payments-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('cards.admin.payments.title') };
}

/** Card payments of every company, with refunds. */
export default async function CardPaymentsPage() {
    const [t, rows] = await Promise.all([
        getT(),
        papi<Schemas['CardPayment'][]>('/platform/billing/card-payments').then(
            (r) => r.data,
        ),
    ]);
    return (
        <>
            <Heading
                icon={<CreditCard />}
                title={t('cards.admin.payments.title')}
                description={t('cards.admin.payments.description')}
            />
            <CardPaymentsTable rows={rows} />
        </>
    );
}
