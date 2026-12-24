import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { MetaRates } from './meta-rates-client';
import { SettingsHeading } from '../heading';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('settingsNav.pages.meta-rates.title') };
}

export default async function MetaRatesPage() {
    await requirePermission('settings.read');
    const rates = await api<Schemas['MetaRate'][]>('/settings/meta-rates');
    return (
        <>
            <SettingsHeading page="meta-rates" />
            <MetaRates rates={rates.data} readOnly />
        </>
    );
}
