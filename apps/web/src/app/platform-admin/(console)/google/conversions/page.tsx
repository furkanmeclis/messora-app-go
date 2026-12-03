import type { Metadata } from 'next';
import { Target } from 'lucide-react';
import { getT } from '@/i18n/server';
import { conversionsQuery, dayIn } from '@/lib/google';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { ConversionsClient } from './conversions-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('google.conversions.title') };
}

/** Sign-ups and first payments by campaign, from Messora's own records. */
export default async function GoogleConversionsPage({
    searchParams,
}: {
    searchParams: Promise<{ from?: string; to?: string; touch?: string }>;
}) {
    const sp = await searchParams;
    const [t, data] = await Promise.all([
        getT(),
        papi<Schemas['PlatformGoogleConversions']>(
            `/platform/google/conversions${conversionsQuery(sp)}`,
        ).then((r) => r.data),
    ]);
    return (
        <>
            <Heading
                icon={<Target />}
                title={t('google.conversions.title')}
                description={t('google.conversions.description')}
            />
            <ConversionsClient
                data={data}
                last={dayIn('Europe/Istanbul', new Date())}
            />
        </>
    );
}
