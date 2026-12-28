import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import { getT } from '@/i18n/server';
import { safeNext } from '@/lib/server/actions';
import {
    getAuthContext,
    getCapabilities,
    signupEmail,
} from '@/lib/server/auth-context';
import { tryMe } from '@/lib/server/auth';
import { FormAlert } from '../_components/fields';
import { StatusBanner } from '../_components/status-banner';
import { AuthCard, AuthLink } from '../_components/shell';
import { LoginForm } from '../forms';
import { workspaceId } from '@/lib/workspace-link';
import { isProvider, oauthErrorCode } from '@/lib/auth/providers';
import {
    OAuthButtons,
    OrDivider,
    PasskeySignIn,
} from '../_components/alt-sign-in';

export async function generateMetadata(): Promise<Metadata> {
    const [t, { tenant }] = await Promise.all([getT(), getAuthContext()]);
    return {
        title: tenant
            ? t('auth.login.titleTenant', { name: tenant.name })
            : t('auth.login.title'),
    };
}

export default async function LoginPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const sp = await searchParams;
    const next = safeNext(sp.next);
    // Already signed in (the website's "Sign in", a bookmark): straight in.
    if (Object.keys(sp).every((k) => k === 'next' || k.startsWith('utm_'))) {
        const signedIn = await tryMe();
        if (signedIn.me) redirect(next);
    }
    const [caps, { tenant }, t, email] = await Promise.all([
        getCapabilities(),
        getAuthContext(),
        getT(),
        signupEmail(),
    ]);

    const notice = sp.reset
        ? { icon: CheckCircle2, text: t('auth.login.passwordChanged') }
        : sp.verified
          ? { icon: CheckCircle2, text: t('auth.login.verified') }
          : sp.joined
            ? { icon: CheckCircle2, text: t('auth.login.joined') }
            : sp.expired
              ? { icon: Clock, text: t('auth.login.expired') }
              : sp.account_deleted
                ? { icon: CheckCircle2, text: t('auth.login.accountDeleted') }
                : null;
    const oauthError = oauthErrorCode(sp.oauth_error);
    const providers = (caps.oauth_providers ?? []).filter(isProvider);
    const workspace = workspaceId(sp.workspace);

    return (
        <AuthCard
            title={
                tenant
                    ? t('auth.login.titleTenant', { name: tenant.name })
                    : t('auth.login.title')
            }
            description={
                tenant
                    ? t('auth.login.descriptionTenant')
                    : // Nobody comes "back" on their first sign-in.
                      sp.verified || email
                      ? undefined
                      : t('auth.login.description')
            }
            logoUrl={tenant?.logoUrl}
            footer={
                // Workspaces invite their people; sign-up lives on the
                // platform address.
                tenant || !caps.signup_enabled ? undefined : (
                    <>
                        {t('auth.login.noAccount')}{' '}
                        <AuthLink href="/signup">
                            {t('auth.login.signup')}
                        </AuthLink>
                    </>
                )
            }
        >
            <div className="flex flex-col gap-5">
                <StatusBanner />
                {notice && (
                    <FormAlert tone={sp.expired ? 'info' : 'success'}>
                        <notice.icon
                            className="mt-0.5 size-4 shrink-0"
                            aria-hidden
                        />
                        <span>{notice.text}</span>
                    </FormAlert>
                )}
                {oauthError && (
                    <FormAlert>
                        <AlertCircle
                            className="mt-0.5 size-4 shrink-0"
                            aria-hidden
                        />
                        <span>{t(`signin.oauth.errors.${oauthError}`)}</span>
                    </FormAlert>
                )}
                {caps.passkeys && (
                    <>
                        <PasskeySignIn next={next} workspace={workspace} />
                        <OrDivider />
                    </>
                )}
                <LoginForm
                    next={next}
                    canReset={caps.password_reset}
                    email={email ?? undefined}
                    workspace={workspace}
                />
                {providers.length > 0 && (
                    <>
                        <OrDivider />
                        <OAuthButtons
                            providers={providers}
                            intent="login"
                            next={next}
                            workspace={workspace}
                        />
                    </>
                )}
            </div>
        </AuthCard>
    );
}
