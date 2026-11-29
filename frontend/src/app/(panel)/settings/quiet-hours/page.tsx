import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { QuietHoursForm } from './quiet-hours-form';
import { SettingsHeading } from '../heading';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('settings.quietHours.title') };
}

export default async function QuietHoursPage() {
    const me = await requirePermission('settings.read');
    const settings = (await api<Schemas['QuietHours']>('/settings/quiet-hours'))
        .data;
    return (
        <>
            <SettingsHeading page="quiet-hours" />
            <div className="max-w-3xl">
                <QuietHoursForm
                    settings={settings}
                    readOnly={!can(me, 'settings.update')}
                />
            </div>
        </>
    );
}
