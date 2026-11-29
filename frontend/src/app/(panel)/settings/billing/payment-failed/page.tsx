import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { PaymentResultPage } from '../payment-result';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('cards.result.failedTitle') };
}

export default async function PaymentFailed({
    searchParams,
}: {
    searchParams: Promise<{ order?: string }>;
}) {
    const { order } = await searchParams;
    return <PaymentResultPage order={order} failedPage />;
}
