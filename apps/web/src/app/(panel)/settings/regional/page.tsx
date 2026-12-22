import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas, Settings } from '@/lib/types';
import { GeneralForm } from '../general-form';
import { SettingsHeading } from '../heading';
import { CompanyRegion } from './company-region';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('settingsNav.pages.regional.title') };
}

/** Settings → Language and time: the workspace's regional defaults. */
export default async function RegionalSettingsPage() {
    const me = await requirePermission('settings.read');
    const [settings, region] = await Promise.all([
        api<Settings>('/settings').then((r) => r.data),
        api<Schemas['WorkspaceRegion']>('/settings/region').then((r) => r.data),
    ]);
    return (
        <>
            <SettingsHeading page="regional" />
            <CompanyRegion
                region={region}
                canEdit={can(me, 'settings.update') && !me.support}
            />
            <GeneralForm
                settings={settings}
                readOnly={!can(me, 'settings.update')}
                part="regional"
            />
        </>
    );
}
