import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { SettingsHeading } from '../heading';
import { QuietHoursForm } from './quiet-hours-form';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('settingsNav.pages.quiet-hours.title') };
}

/** Settings → Quiet hours: when campaign and automation sends wait. */
export default async function QuietHoursPage() {
    const me = await requirePermission('settings.read');
    const quietHours = (
        await api<Schemas['QuietHours']>('/settings/quiet-hours')
    ).data;
    return (
        <>
            <SettingsHeading page="quiet-hours" />
            <div className="max-w-3xl">
                <QuietHoursForm
                    quietHours={quietHours}
                    readOnly={!can(me, 'settings.update')}
                />
            </div>
        </>
    );
}
