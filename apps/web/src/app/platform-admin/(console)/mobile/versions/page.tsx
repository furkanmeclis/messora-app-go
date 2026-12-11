import type { Metadata } from 'next';
import { Smartphone } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi, requirePlatformMe } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { VersionsForm } from './versions-form';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('mobileApp.versions.title') };
}

/** The app versions per platform: the newest one and the oldest allowed. */
export default async function MobileVersionsPage() {
    const [t, , versions] = await Promise.all([
        getT(),
        requirePlatformMe(),
        papi<Schemas['PlatformMobileVersions']>(
            '/platform/mobile-app/versions',
        ).then((r) => r.data),
    ]);
    return (
        <>
            <Heading
                icon={<Smartphone />}
                title={t('mobileApp.versions.title')}
                description={t('mobileApp.versions.description')}
            />
            <VersionsForm versions={versions} />
        </>
    );
}
