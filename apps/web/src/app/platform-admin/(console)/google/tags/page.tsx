import type { Metadata } from 'next';
import { Tags } from 'lucide-react';
import { getT } from '@/i18n/server';
import { googleRead } from '@/lib/server/google';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { Problem } from '../google-ui';
import { ConnectSteps } from './guide';
import { TagsClient } from './tags-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('google.tags.title') };
}

/** The public website's Tag Manager container. */
export default async function GoogleTagsPage({
    searchParams,
}: {
    searchParams: Promise<{ workspace?: string }>;
}) {
    const { workspace } = await searchParams;
    const q =
        workspace && /^\d{1,20}$/.test(workspace)
            ? `?workspace=${workspace}`
            : '';
    const [t, data, settings] = await Promise.all([
        getT(),
        googleRead<Schemas['PlatformGoogleTags']>(`/tags${q}`),
        papi<Schemas['PlatformGoogleSettings']>(
            '/platform/google/settings',
        ).then((r) => r.data),
    ]);
    return (
        <>
            <Heading
                icon={<Tags />}
                title={t('google.tags.title')}
                description={t('google.tags.description')}
            />
            {data.ok ? (
                <TagsClient
                    data={data.data}
                    measurementId={settings.ga4_measurement_id.value}
                />
            ) : (
                <div className="grid gap-6">
                    <Problem result={data} service="tag_manager" />
                    {data.code === 'GOOGLE_NOT_CONFIGURED' && <ConnectSteps />}
                </div>
            )}
        </>
    );
}
