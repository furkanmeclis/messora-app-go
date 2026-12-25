import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { DefaultsForm } from './defaults-form';
import { WaitingAlertsForm } from './waiting-form';
import { SettingsHeading } from '../heading';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('notifications.workspace.title') };
}

/** Settings → Notifications: what members get by default. */
export default async function NotificationDefaultsPage() {
    const me = await requirePermission('settings.read');
    const [defaults, waiting] = await Promise.all([
        api<Schemas['NotificationDefaults']>('/settings/notifications'),
        api<Schemas['WaitingAlerts']>('/settings/waiting-alerts'),
    ]).then((r) => [r[0].data, r[1].data] as const);
    return (
        <>
            <SettingsHeading page="notifications" />
            <div className="grid gap-6">
                <WaitingAlertsForm
                    alerts={waiting}
                    readOnly={!can(me, 'settings.update')}
                />
                <DefaultsForm
                    defaults={defaults}
                    readOnly={!can(me, 'settings.update')}
                />
            </div>
        </>
    );
}
