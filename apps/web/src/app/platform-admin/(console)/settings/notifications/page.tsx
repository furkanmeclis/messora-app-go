import type { Metadata } from 'next';
import { BellRing } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi, requirePlatformMe } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { EmailSenderForm } from './email-form';
import { MobilePushForm } from './mobile-push-form';
import { WebPushForm } from './web-push-form';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('notifications.platformPage.title') };
}

/**
 * How the platform reaches people: the e-mail sender, web push (the VAPID
 * key pair) and mobile push (Expo's push service).
 */
export default async function NotificationSettingsPage() {
    const [t, me, email, web, mobile] = await Promise.all([
        getT(),
        requirePlatformMe(),
        papi<Schemas['PlatformEmail']>('/platform/email').then((r) => r.data),
        papi<Schemas['PlatformWebPush']>('/platform/web-push').then(
            (r) => r.data,
        ),
        papi<Schemas['PlatformMobilePush']>('/platform/mobile-push').then(
            (r) => r.data,
        ),
    ]);
    return (
        <>
            <Heading
                icon={<BellRing />}
                title={t('notifications.platformPage.title')}
                description={t('notifications.platformPage.description')}
            />
            <div className="grid items-start gap-6 xl:grid-cols-2">
                <div className="grid min-w-0 gap-6">
                    <EmailSenderForm
                        email={email}
                        defaultTestTo={me.admin.email}
                    />
                </div>
                <div className="grid min-w-0 gap-6">
                    <WebPushForm config={web} />
                    <MobilePushForm config={mobile} />
                </div>
            </div>
        </>
    );
}
