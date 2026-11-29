import type { Metadata } from 'next';
import { BellRing } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { WebPushForm } from './web-push-form';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('notifications.admin.title') };
}

/** Web push: the platform's VAPID key pair. */
export default async function WebPushPage() {
    const [t, cfg] = await Promise.all([
        getT(),
        papi<Schemas['PlatformWebPush']>('/platform/web-push').then(
            (r) => r.data,
        ),
    ]);
    return (
        <>
            <Heading
                icon={<BellRing />}
                title={t('notifications.admin.title')}
                description={t('notifications.admin.description')}
            />
            <WebPushForm config={cfg} />
        </>
    );
}
