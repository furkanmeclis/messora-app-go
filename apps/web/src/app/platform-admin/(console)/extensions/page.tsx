import type { Metadata } from 'next';
import { Puzzle } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../heading';
import { ExtensionsAdmin } from './extensions-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('market.admin.title') };
}

/** The published extensions: versions, states, rollout, installations. */
export default async function ExtensionsPage() {
    const [t, list] = await Promise.all([
        getT(),
        papi<Schemas['PlatformExtension'][]>('/platform/extensions'),
    ]);
    return (
        <>
            <Heading
                icon={<Puzzle />}
                title={t('market.admin.title')}
                description={t('market.admin.description')}
            />
            <ExtensionsAdmin extensions={list.data} />
        </>
    );
}
