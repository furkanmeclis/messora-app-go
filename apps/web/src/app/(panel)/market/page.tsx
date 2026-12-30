import type { Metadata } from 'next';
import { getLocale, getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requirePermission } from '@/lib/server/auth';
import { ClickfixSuggestion } from '@/components/clickfix-suggestion';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../panel-header';
import { Market } from './market-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('market.title') };
}

/** The market (docs/EXTENSIONS.md): the catalogue and the installed tab. */
export default async function MarketPage({
    searchParams,
}: {
    searchParams: Promise<{ tab?: string; category?: string }>;
}) {
    const me = await requirePermission('extensions.manage');
    const [t, locale, sp] = await Promise.all([
        getT(),
        getLocale(),
        searchParams,
    ]);
    const [catalogue, installed] = await Promise.all([
        api<Schemas['Extension'][]>(`/extensions?lang=${locale}`),
        api<Schemas['InstalledExtension'][]>(
            `/extension-installations?lang=${locale}`,
        ),
    ]);
    return (
        <>
            <PageHeading
                title={t('market.title')}
                description={t('market.description')}
            />
            {catalogue.data.some(
                (e) => e.key === 'clickfix' && !e.installed,
            ) && <ClickfixSuggestion userId={me.user.id} variant="card" />}
            <Market
                catalogue={catalogue.data}
                installed={installed.data}
                tab={sp.tab === 'installed' ? 'installed' : 'catalogue'}
                category={sp.category}
            />
        </>
    );
}
