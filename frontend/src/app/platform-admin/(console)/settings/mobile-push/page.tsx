import type { Metadata } from 'next';
import { Smartphone } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { MobilePushForm } from './mobile-push-form';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('notifications.mobileAdmin.title') };
}

/** Mobile push: Expo's push service and its sealed access token. */
export default async function MobilePushPage() {
    const [t, cfg] = await Promise.all([
        getT(),
        papi<Schemas['PlatformMobilePush']>('/platform/mobile-push').then(
            (r) => r.data,
        ),
    ]);
    return (
        <>
            <Heading
                icon={<Smartphone />}
                title={t('notifications.mobileAdmin.title')}
                description={t('notifications.mobileAdmin.description')}
            />
            <MobilePushForm config={cfg} />
        </>
    );
}
