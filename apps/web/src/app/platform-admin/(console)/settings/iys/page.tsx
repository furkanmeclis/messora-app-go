import type { Metadata } from 'next';
import { ShieldCheck } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { IysRequirement } from './iys-requirement';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('platform.iys.title') };
}

/** İYS: the platform requirement and the companies exempt from it. */
export default async function Page() {
    const [t, settings, exemptions] = await Promise.all([
        getT(),
        papi<Schemas['PlatformIysSettings']>('/platform/iys').then(
            (r) => r.data,
        ),
        papi<Schemas['PlatformIysExemption'][]>('/platform/iys/exemptions')
            .then((r) => r.data)
            .catch(() => [] as Schemas['PlatformIysExemption'][]),
    ]);
    return (
        <>
            <Heading
                icon={<ShieldCheck />}
                title={t('platform.iys.title')}
                description={t('platform.iys.description')}
            />
            <div className="grid max-w-3xl gap-6">
                <IysRequirement settings={settings} exemptions={exemptions} />
            </div>
        </>
    );
}
