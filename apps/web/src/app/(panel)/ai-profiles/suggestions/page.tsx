import type { Metadata } from 'next';
import { SuggestionsClient } from '@/components/routines/suggestions-client';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../../panel-header';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('routines.suggestions.title') };
}

/** Ora's texts for the AI profiles; a person applies them. */
export default async function SuggestionsPage() {
    await requirePermission('ai.manage');
    const [t, list] = await Promise.all([
        getT(),
        api<Schemas['AIProfileSuggestion'][]>('/ai/profile-suggestions'),
    ]);
    return (
        <>
            <PageHeading
                title={t('routines.suggestions.title')}
                description={t('routines.suggestions.subtitle')}
            />
            <SuggestionsClient list={list.data} />
        </>
    );
}
