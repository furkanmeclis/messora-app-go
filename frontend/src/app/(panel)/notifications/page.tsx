import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../panel-header';
import { NotificationsList } from './notifications-list';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('notifications.title') };
}

/** Every notification of the person in this workspace. */
export default async function NotificationsPage() {
    const t = await getT();
    const list = (
        await api<Schemas['NotificationList']>('/notifications?limit=30')
    ).data;
    return (
        <>
            <PageHeading
                title={t('notifications.title')}
                description={t('notifications.description')}
            />
            <NotificationsList initial={list} />
        </>
    );
}
