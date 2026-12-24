import type { Metadata } from 'next';
import { Palette } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { BrandingForm, LegalForm } from '../runtime-forms';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('admin.settings.branding.pageTitle') };
}

/** The platform's name, website and support links, and legal pages. */
export default async function Page() {
    const [t, settings] = await Promise.all([
        getT(),
        papi<Schemas['PlatformRuntimeSettings']>(
            '/platform/runtime-settings',
        ).then((r) => r.data),
    ]);
    return (
        <>
            <Heading
                icon={<Palette />}
                title={t('admin.settings.branding.pageTitle')}
                description={t('admin.settings.branding.pageDescription')}
            />
            <div className="grid items-start gap-6 2xl:grid-cols-2">
                <BrandingForm settings={settings} />
                <LegalForm settings={settings} />
            </div>
        </>
    );
}
