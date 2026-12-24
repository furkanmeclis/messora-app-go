import type { Metadata } from 'next';
import { Settings } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../heading';
import { TrialForm } from './runtime-forms';
import { SettingsForm } from './settings-form';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('platform.settings.title') };
}

export default async function PlatformSettingsPage() {
    const [t, settings, runtime] = await Promise.all([
        getT(),
        papi<Schemas['PlatformSettings']>('/platform/settings').then(
            (r) => r.data,
        ),
        papi<Schemas['PlatformRuntimeSettings']>(
            '/platform/runtime-settings',
        ).then((r) => r.data),
    ]);
    return (
        <>
            <Heading
                icon={<Settings />}
                title={t('platform.settings.title')}
                description={t('platform.settings.description')}
            />
            <div className="grid gap-6 xl:grid-cols-2">
                <SettingsForm settings={settings} />
                <TrialForm settings={runtime} />
            </div>
        </>
    );
}
