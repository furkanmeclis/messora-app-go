import type { Metadata } from 'next';
import { Landmark } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { BillingSettingsForm } from './settings-client';
import { TaxRates } from './tax-rates';
import { TryPriceRates } from './try-price-rates';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('billing.admin.settings.title') };
}

/** The TL price rate, taxes, seller identity, bank accounts and prices. */
export default async function BillingSettingsPage() {
    const [t, settings, rates, tryRates] = await Promise.all([
        getT(),
        papi<Schemas['PlatformBillingSettings']>(
            '/platform/billing/settings',
        ).then((r) => r.data),
        papi<Schemas['TaxRate'][]>('/platform/billing/tax-rates').then(
            (r) => r.data,
        ),
        papi<Schemas['TryPriceRates']>(
            '/platform/billing/try-price-rates',
        ).then((r) => r.data),
    ]);
    return (
        <>
            <Heading
                icon={<Landmark />}
                title={t('billing.admin.settings.title')}
                description={t('billing.admin.settings.description')}
            />
            <div className="grid gap-6">
                <TryPriceRates rates={tryRates} />
                <TaxRates rates={rates} />
                <BillingSettingsForm settings={settings} />
            </div>
        </>
    );
}
