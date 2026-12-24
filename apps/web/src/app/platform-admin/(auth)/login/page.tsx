import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Info, ShieldCheck } from 'lucide-react';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { tryPlatformMe } from '@/lib/server/platform';
import { safeNext } from '@/lib/safe-next';
import type { Schemas } from '@/lib/types';
import { FormAlert } from '@/app/(auth)/_components/fields';
import { AuthCard } from '@/app/(auth)/_components/shell';
import { isActionRender } from '../action-render';
import { PlatformLoginForm } from '../forms';
import { PlatformPasskeySignIn } from '../passkey-sign-in';
import { OrDivider } from '@/app/(auth)/_components/alt-sign-in';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('platform.login.metaTitle') };
}

export default async function PlatformLoginPage({
    searchParams,
}: {
    searchParams: Promise<{ next?: string | string[] }>;
}) {
    const raw = (await searchParams).next;
    // Where to go afterwards, e.g. an AI app's admin consent page.
    const next = safeNext(Array.isArray(raw) ? raw[0] : raw);
    const me = await tryPlatformMe().catch(() => null);
    if (me && me !== 'invalid' && !(await isActionRender())) redirect(next);
    const [t, caps] = await Promise.all([
        getT(),
        api<Schemas['PlatformAuthCapabilities']>(
            '/platform/auth/capabilities',
            { auth: 'none' },
        )
            .then((r) => r.data)
            .catch((): Schemas['PlatformAuthCapabilities'] => ({
                bootstrap_required: false,
            })),
    ]);
    return (
        <AuthCard
            icon={ShieldCheck}
            title={t('platform.login.title')}
            description={t('platform.login.description')}
        >
            <div className="flex flex-col gap-5">
                {caps.bootstrap_required && (
                    <FormAlert tone="info">
                        <Info
                            className="mt-0.5 size-4 shrink-0 text-primary"
                            aria-hidden
                        />
                        <span>{t('platform.login.bootstrapHint')}</span>
                    </FormAlert>
                )}
                <PlatformLoginForm next={next} />
                {caps.passkeys && (
                    <>
                        <OrDivider />
                        <PlatformPasskeySignIn next={next} />
                    </>
                )}
            </div>
        </AuthCard>
    );
}
