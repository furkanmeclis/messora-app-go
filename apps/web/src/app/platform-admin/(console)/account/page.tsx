import type { Metadata } from 'next';
import { Fingerprint } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import { baseDomain } from '@/lib/server/auth-context';
import type { Schemas } from '@/lib/types';
import { PasskeysCard } from '@/components/passkeys-card';
import { Heading } from '../heading';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('signin.admin.accountTitle') };
}

/** The platform admin's own passkeys (Phase 18 P7). */
export default async function PlatformAccountPage() {
    const [t, passkeys, caps] = await Promise.all([
        getT(),
        papi<Schemas['Passkey'][]>('/platform/me/passkeys').then((r) => r.data),
        papi<Schemas['PlatformAuthCapabilities']>(
            '/platform/auth/capabilities',
        ).then((r) => r.data),
    ]);
    return (
        <>
            <Heading
                icon={<Fingerprint />}
                title={t('signin.admin.accountTitle')}
                description={t('signin.admin.accountDescription')}
            />
            <div className="max-w-3xl">
                <PasskeysCard
                    passkeys={passkeys}
                    available={caps.passkeys ?? false}
                    base={baseDomain()}
                    platform
                />
            </div>
        </>
    );
}
