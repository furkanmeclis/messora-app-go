import type { Metadata } from 'next';
import { ShieldCheck } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { AdminsClient } from './admins-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('admin.admins.title') };
}

/** Platform admins: who can sign in to the admin panel, add and remove. */
export default async function PlatformAdminsPage() {
    const [t, admins] = await Promise.all([
        getT(),
        papi<Schemas['PlatformAdminAccount'][]>('/platform/admins').then(
            (r) => r.data,
        ),
    ]);
    return (
        <>
            <Heading
                icon={<ShieldCheck />}
                title={t('admin.admins.title')}
                description={t('admin.admins.description')}
            />
            <AdminsClient admins={admins} />
        </>
    );
}
