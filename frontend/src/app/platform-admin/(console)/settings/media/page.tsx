import type { Metadata } from 'next';
import { Image as ImageIcon } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { MediaForm } from '../runtime-forms';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('admin.settings.media.pageTitle') };
}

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
                icon={<ImageIcon />}
                title={t('admin.settings.media.pageTitle')}
                description={t('admin.settings.media.pageDescription')}
            />
            <div className="grid max-w-3xl gap-6">
                <MediaForm settings={settings} />
            </div>
        </>
    );
}
