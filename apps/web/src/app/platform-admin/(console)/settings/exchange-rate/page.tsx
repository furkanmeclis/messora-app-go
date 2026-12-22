import type { Metadata } from 'next';
import { DollarSign } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { ExchangeRate } from './exchange-rate-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('cards.admin.fx.title') };
}

/** The USD → TL rate (TCMB daily or by hand) and its history. */
export default async function ExchangeRatePage() {
    const [t, fx] = await Promise.all([
        getT(),
        papi<Schemas['FXOverview']>('/platform/billing/fx').then((r) => r.data),
    ]);
    return (
        <>
            <Heading
                icon={<DollarSign />}
                title={t('cards.admin.fx.title')}
                description={t('cards.admin.fx.description')}
            />
            <ExchangeRate fx={fx} />
        </>
    );
}
