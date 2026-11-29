import type { Metadata } from 'next';
import { Flag } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { FlagsForm } from '../runtime-forms';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('admin.settings.flags.pageTitle') };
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
                icon={<Flag />}
                title={t('admin.settings.flags.pageTitle')}
                description={t('admin.settings.flags.pageDescription')}
            />
            <div className="grid max-w-3xl gap-6">
                <FlagsForm settings={settings} />
            </div>
        </>
    );
}
