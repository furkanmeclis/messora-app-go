import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { DefaultsForm } from './defaults-form';
import { SettingsHeading } from '../heading';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('notifications.workspace.title') };
}

/** Settings → Notifications: what members get by default. */
export default async function NotificationDefaultsPage() {
    const me = await requirePermission('settings.read');
    const defaults = (
        await api<Schemas['NotificationDefaults']>('/settings/notifications')
    ).data;
    return (
        <>
            <SettingsHeading page="notifications" />
            <DefaultsForm
                defaults={defaults}
                readOnly={!can(me, 'settings.update')}
            />
        </>
    );
}
