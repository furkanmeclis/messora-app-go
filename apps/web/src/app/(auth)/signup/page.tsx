import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { getT } from '@/i18n/server';
import { attributionFromRequest } from '@/lib/attribution';
import { getCapabilities, signupDraft } from '@/lib/server/auth-context';
import { AuthCard, AuthLink } from '../_components/shell';
import { SignupForm } from '../forms';
import { FormAlert } from '../_components/fields';
import { OAuthButtons, OrDivider } from '../_components/alt-sign-in';
import { getOAuthSignup } from '@/lib/server/oauth';
import {
    isProvider,
    oauthErrorCode,
    PROVIDER_LABELS,
} from '@/lib/auth/providers';
import { AlertCircle, BadgeCheck, Gift } from 'lucide-react';
import { api } from '@/lib/server/api';
import { serverConfig } from '@/lib/server/config';
import { getInviteCookie, getPlanCookie } from '@/lib/server/invite';
import { cleanInvite, INVITE_PARAM } from '@/lib/referrals';
import { cleanPlan, PLAN_PARAM } from '@/lib/signup-plan';
import type { Schemas } from '@/lib/types';
import { InviteNote } from './invite-note';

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
    const [t, caps, query, h, oauth, draft] = await Promise.all([
        getT(),
        getCapabilities(),
        searchParams,
        headers(),
        getOAuthSignup(),
        signupDraft(),
    ]);
    const providers = caps.oauth_signup
        ? (caps.oauth_providers ?? []).filter(isProvider)
        : [];
    const oauthError = oauthErrorCode(
        typeof query.oauth_error === 'string' ? query.oauth_error : undefined,
    );
    // The website's utm_*/ft_* parameters (or an ad's), sent with the sign-up.
    // Back from the provider the address says nothing (the referrer would be
    // the provider); the API kept what the start of the round trip sent.
    const attribution = oauth
        ? undefined
        : attributionFromRequest(query, h.get('referer'));
    // An invitation link (?invite=CODE), or one kept through the provider.
    const invite =
        cleanInvite(query[INVITE_PARAM]) ?? (await getInviteCookie());
    // The plan chosen on the website (?plan=KEY): the trial gets its limits.
    const plan =
        cleanPlan(query[PLAN_PARAM]) ??
        (oauth ? await getPlanCookie() : undefined);
    const invitation =
        invite && caps.signup_enabled
            ? await api<Schemas['SignupInvite']>(
                  `/auth/signup/invite?code=${encodeURIComponent(invite)}`,
                  { auth: 'none' },
              )
                  .then((r) => r.data)
                  .catch(() => null)
            : null;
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
            <div className="flex flex-col gap-5">
                {oauthError && (
                    <FormAlert>
                        <AlertCircle
                            className="mt-0.5 size-4 shrink-0"
                            aria-hidden
                        />
                        <span>{t(`signin.oauth.errors.${oauthError}`)}</span>
                    </FormAlert>
                )}
                {oauth && (
                    <FormAlert tone="success">
                        <BadgeCheck
                            className="mt-0.5 size-4 shrink-0"
                            aria-hidden
                        />
                        <span>
                            {t('signin.oauth.signupNotice', {
                                provider: isProvider(oauth.provider)
                                    ? PROVIDER_LABELS[oauth.provider]
                                    : oauth.provider,
                                email: oauth.email,
                            })}
                            {oauth.privateEmail && (
                                <span className="mt-1 block">
                                    {t('signin.oauth.relayNotice')}
                                </span>
                            )}
                        </span>
                    </FormAlert>
                )}
                {invitation?.valid && (
                    <FormAlert tone="success">
                        <Gift className="mt-0.5 size-4 shrink-0" aria-hidden />
                        <InviteNote invitation={invitation} />
                    </FormAlert>
                )}
                {!oauth && caps.signup_enabled && providers.length > 0 && (
                    <>
                        <OAuthButtons
                            providers={providers}
                            intent="signup"
                            invite={invite}
                            plan={plan}
                            attribution={attribution}
                        />
                        <OrDivider />
                    </>
                )}
                <SignupForm
                    contactUrl={CONTACT_URL}
                    closed={!caps.signup_enabled}
                    legal={caps.links}
                    attribution={attribution}
                    turnstileSitekey={serverConfig().turnstileSitekey}
                    invite={invitation?.valid ? invite : undefined}
                    plan={plan}
                    draft={draft ?? undefined}
                    oauth={
                        oauth
                            ? { email: oauth.email, name: oauth.name }
                            : undefined
                    }
                />
            </div>
        </AuthCard>
    );
}
