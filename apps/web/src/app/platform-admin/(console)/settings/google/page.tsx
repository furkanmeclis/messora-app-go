import type { Metadata } from 'next';
import { ChartNoAxesCombined } from 'lucide-react';
import { getT } from '@/i18n/server';
import { errorMessage } from '@/lib/server/actions';
import { ApiError } from '@/lib/server/api';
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
    // The reasons in the admin's language, as on the pages themselves.
    for (const c of config.checks)
        if (!c.ok && c.code)
            c.detail = await errorMessage(
                new ApiError(409, c.code, c.detail ?? '', ''),
            );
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
