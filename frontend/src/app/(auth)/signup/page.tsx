import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { getT } from '@/i18n/server';
import { attributionFromRequest } from '@/lib/attribution';
import { getCapabilities } from '@/lib/server/auth-context';
import { AuthCard, AuthLink } from '../_components/shell';
import { SignupForm } from '../forms';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('auth.signup.metaTitle') };
}

/** Where people who want a workspace go while sign-up is closed. */
const CONTACT_URL = 'mailto:merhaba@messora.tech';

export default async function SignupPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const [t, caps, query, h] = await Promise.all([
        getT(),
        getCapabilities(),
        searchParams,
        headers(),
    ]);
    // The website's utm_*/ft_* parameters (or an ad's), sent with the sign-up.
    const attribution = attributionFromRequest(query, h.get('referer'));
    return (
        <AuthCard
            title={t('auth.signup.title')}
            description={t('auth.signup.description')}
            footer={
                <>
                    {t('auth.signup.haveAccount')}{' '}
                    <AuthLink href="/login">{t('auth.signup.signin')}</AuthLink>
                </>
            }
        >
            <SignupForm
                contactUrl={CONTACT_URL}
                closed={!caps.signup_enabled}
                legal={caps.links}
                attribution={attribution}
            />
        </AuthCard>
    );
}
