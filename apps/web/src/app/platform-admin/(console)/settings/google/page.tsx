import type { Metadata } from 'next';
import { ChartNoAxesCombined } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { GoogleForm } from './google-form';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('google.settings.title') };
}

/** The connection of the Google pages. */
export default async function GoogleSettingsPage() {
    const [t, config] = await Promise.all([
        getT(),
        papi<Schemas['PlatformGoogleSettings']>(
            '/platform/google/settings',
        ).then((r) => r.data),
    ]);
    return (
        <>
            <Heading
                icon={<ChartNoAxesCombined />}
                title={t('google.settings.title')}
                description={t('google.settings.description')}
            />
            <GoogleForm config={config} />
        </>
    );
}
