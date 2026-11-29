import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { SettingsHeading } from '../heading';
import { TemplateDefaultsForm } from './template-defaults-form';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('settingsNav.pages.template-defaults.title') };
}

/** Settings → Template defaults: what a new template starts with. */
export default async function TemplateDefaultsPage() {
    const me = await requirePermission('settings.read');
    const defaults = (
        await api<Schemas['TemplateDefaults']>('/settings/template-defaults')
    ).data;
    return (
        <>
            <SettingsHeading page="template-defaults" />
            <div className="max-w-3xl">
                <TemplateDefaultsForm
                    defaults={defaults}
                    readOnly={!can(me, 'settings.update')}
                    canCreate={
                        can(me, 'templates.manage') && can(me, 'channels.read')
                    }
                />
            </div>
        </>
    );
}
