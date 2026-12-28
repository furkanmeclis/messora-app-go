'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { api, ApiError } from '@/lib/server/api';
import { errorMessage, field, runAction, safeNext } from '@/lib/server/actions';
import {
    clearMfaToken,
    clearPendingEmailCode,
    clearSession,
    getMfaToken,
    getPendingEmailCode,
    offerPasskey,
    setMfaToken,
    setPendingEmailCode,
    setRememberChoice,
    setSessionToken,
    takeRememberChoice,
} from '@/lib/server/session';
import { serverConfig } from '@/lib/server/config';
import { clearOAuthSignup, getOAuthSignup } from '@/lib/server/oauth';
import {
    clearSignupCookies,
    rememberSignup,
    signupEmail,
} from '@/lib/server/auth-context';
import { landingPath } from '@/lib/server/landing';
import type { ActionResult, Schemas } from '@/lib/types';
import { getLocale, getT, LOCALE_COOKIE } from '@/i18n/server';
import { isLocale } from '@/i18n/config';
import {
    AUTH_ERROR_CODES,
    type ResendVerificationRequest,
    type SignupRequest,
    type SignupResponse,
    type SwitchWorkspaceResponse,
    type VerifyEmailResponse,
} from '@/lib/auth/contracts';
import { parseAttribution } from '@/lib/attribution';
import { cleanInvite } from '@/lib/referrals';
import { clearInviteCookie, clearPlanCookie } from '@/lib/server/invite';
import { cleanPlan } from '@/lib/signup-plan';
import { PASSWORD_MIN } from '@/lib/auth/password-strength';
import { workspaceId, workspaceOfPath } from '@/lib/workspace-link';
import { secondsUntil } from '@/lib/auth/otp';

type SessionCreated = Schemas['SessionCreated'];
type LoginResult = Schemas['LoginResult'];

async function startSession(s: SessionCreated, persistent = true) {
    await setSessionToken(s.session_token, s.expires_at, persistent);
    await clearMfaToken();
    await clearPendingEmailCode();
}

export async function loginAction(
    _prev: ActionResult | null,
    form: FormData,
): Promise<ActionResult> {
    const next = safeNext(field(form, 'next'));
    const remember = form.get('remember') === 'on';
    const res = await runAction(
        async () =>
            (
                await api<LoginResult>('/auth/login', {
                    method: 'POST',
                    auth: 'none',
                    workspace:
                        workspaceId(field(form, 'workspace')) ??
                        workspaceOfPath(next),
                    body: {
                        email: field(form, 'email'),
                        password: String(form.get('password') ?? ''),
                    },
                })
            ).data,
    );
    if (!res.ok) return res;
    if (res.data.status === 'mfa_required' && res.data.mfa_token) {
        await setMfaToken(res.data.mfa_token);
        await setRememberChoice(remember);
        redirect(`/login/verify?next=${encodeURIComponent(next)}`);
    }
    if (res.data.status === 'email_code_required' && res.data.email_code) {
        await keepEmailCode(res.data.email_code, field(form, 'email'));
        await setRememberChoice(remember, 30 * 60);
        redirect(`/login/code?next=${encodeURIComponent(next)}`);
    }
    if (res.data.session) {
        await startSession(res.data.session, remember);
        await offerPasskey();
        const to = await landingPath(res.data.session.session_token, next);
        await clearSignupCookies();
        redirect(to);
    }
    redirect(next);
}

async function keepEmailCode(
    c: Schemas['EmailCodeChallenge'],
    email: string,
): Promise<void> {
    await setPendingEmailCode({
        token: c.token,
        email,
        sent: c.sent,
        resendAt: Date.parse(c.resend_at),
    });
}

/** Completes a sign-in on a new device with the code from the e-mail. */
export async function emailCodeAction(
    _prev: ActionResult | null,
    form: FormData,
): Promise<ActionResult> {
    const pending = await getPendingEmailCode();
    if (!pending) redirect('/login?expired=1');
    const res = await runAction(
        async () =>
            (
                await api<SessionCreated>('/auth/login/email-code', {
                    method: 'POST',
                    auth: 'none',
                    body: { token: pending.token, code: field(form, 'code') },
                })
            ).data,
    );
    if (!res.ok) {
        if (res.code === AUTH_ERROR_CODES.emailSignInExpired) {
            await clearPendingEmailCode();
            redirect('/login?expired=1');
        }
        return res;
    }
    await startSession(res.data, await takeRememberChoice());
    await offerPasskey();
    const to = await landingPath(
        res.data.session_token,
        safeNext(field(form, 'next')),
    );
    await clearSignupCookies();
    redirect(to);
}

/** Sends a new code for the pending sign-in. */
export async function resendEmailCodeAction(): Promise<ResendState> {
    const pending = await getPendingEmailCode();
    if (!pending) redirect('/login?expired=1');
    const at = Date.now();
    try {
        const c = (
            await api<Schemas['EmailCodeChallenge']>(
                '/auth/login/email-code/resend',
                {
                    method: 'POST',
                    auth: 'none',
                    body: { token: pending.token },
                },
            )
        ).data;
        await keepEmailCode(c, pending.email);
        return {
            status: c.sent ? 'sent' : 'error',
            message: c.sent
                ? undefined
                : (await getT())('auth.emailCode.notSent'),
            cooldown: secondsUntil(Date.parse(c.resend_at), at),
            at,
        };
    } catch (err) {
        if (!(err instanceof ApiError)) throw err;
        if (err.code === AUTH_ERROR_CODES.emailSignInExpired) {
            await clearPendingEmailCode();
            redirect('/login?expired=1');
        }
        return {
            status: 'error',
            message: await errorMessage(err),
            cooldown:
                err.status === 429 ? (err.retryAfter ?? RESEND_COOLDOWN) : 0,
            at,
        };
    }
}

export async function verifyMfaAction(
    _prev: ActionResult | null,
    form: FormData,
): Promise<ActionResult> {
    const token = await getMfaToken();
    if (!token) redirect('/login');
    const code = field(form, 'code');
    const recovery = field(form, 'recovery_code');
    const res = await runAction(
        async () =>
            (
                await api<SessionCreated>('/auth/login/mfa', {
                    method: 'POST',
                    auth: 'none',
                    body: recovery
                        ? {
                              mfa_token: token,
                              recovery_code: recovery.toLowerCase(),
                          }
                        : { mfa_token: token, code },
                })
            ).data,
    );
    if (!res.ok) {
        if (res.code === 'MFA_EXPIRED') {
            await clearMfaToken();
            redirect('/login?expired=1');
        }
        return res;
    }
    await startSession(res.data, await takeRememberChoice());
    const to = await landingPath(
        res.data.session_token,
        safeNext(field(form, 'next')),
    );
    await clearSignupCookies();
    redirect(to);
}

export async function acceptInvitationAction(
    _prev: ActionResult | null,
    form: FormData,
): Promise<ActionResult> {
    const res = await runAction(
        async () =>
            (
                await api<SessionCreated>('/invitations/accept', {
                    method: 'POST',
                    auth: 'none',
                    workspace: field(form, 'workspace'),
                    body: {
                        token: field(form, 'token'),
                        name: field(form, 'name') || undefined,
                        password: String(form.get('password') ?? ''),
                        code: field(form, 'code') || undefined,
                    },
                })
            ).data,
    );
    // Joined with the link the inviter was shown: the address is confirmed
    // by e-mail first, like after a sign-up.
    if (!res.ok && res.code === AUTH_ERROR_CODES.emailNotVerified) {
        await rememberSignup({
            email: field(form, 'email_display'),
            name: field(form, 'name'),
            company_name: '',
            country: '',
        });
        redirect('/verify-email/sent');
    }
    // Joined with a link that was handed over: on a device the account does
    // not know, the usual sign-in with its code follows.
    if (!res.ok && res.code === AUTH_ERROR_CODES.signInToContinue) {
        const ws = workspaceId(field(form, 'workspace'));
        redirect(`/login?joined=1${ws ? `&workspace=${ws}` : ''}`);
    }
    if (!res.ok) return res;
    await startSession(res.data);
    redirect(await landingPath(res.data.session_token));
}

export async function forgotPasswordAction(
    _prev: ActionResult<{ email: string }> | null,
    form: FormData,
): Promise<ActionResult<{ email: string }>> {
    const email = field(form, 'email');
    const captcha = field(form, 'cf-turnstile-response');
    return runAction(
        () =>
            api('/auth/password/forgot', {
                method: 'POST',
                auth: 'none',
                captcha,
                body: { email },
            }).then(() => ({ email })),
        (await getT())('auth.forgot.sent'),
    );
}

export async function resetPasswordAction(
    _prev: ActionResult | null,
    form: FormData,
): Promise<ActionResult> {
    const res = await runAction(() =>
        api('/auth/password/reset', {
            method: 'POST',
            auth: 'none',
            workspace: field(form, 'workspace'),
            body: {
                token: field(form, 'token'),
                password: String(form.get('password') ?? ''),
            },
        }).then(() => undefined),
    );
    if (!res.ok) return res;
    redirect('/login?reset=1');
}

export async function signupAction(
    _prev: ActionResult | null,
    form: FormData,
): Promise<ActionResult> {
    const t = await getT();
    const body: SignupRequest = {
        name: field(form, 'name'),
        email: field(form, 'email'),
        password: String(form.get('password') ?? ''),
        company_name: field(form, 'company_name'),
        locale: await getLocale(),
        accept_terms: true,
    };
    // How the person reached the sign-up; checked again here (hidden field).
    const attribution = parseAttribution(String(form.get('attribution') ?? ''));
    if (attribution) body.attribution = attribution;
    // The invitation code of the sign-up link (checked again by the API).
    const invite = cleanInvite(form.get('referral_code'));
    // The company's region: decides the currency and tax of billing.
    const country = field(form, 'country');
    if (country) body.country = country;
    const timezone = field(form, 'timezone').slice(0, 64);
    if (timezone) body.timezone = timezone;
    if (invite) body.referral_code = invite;
    // The plan chosen on the website: the API decides whether it is offered.
    const plan = cleanPlan(form.get('plan'));
    if (plan) body.plan = plan;
    // A sign-up that started with GitHub or Google (HttpOnly cookie).
    const oauth = await getOAuthSignup();
    if (oauth) body.oauth_ticket = oauth.ticket;
    // The form checks all of this first; this covers requests without it.
    const fieldErrors: Record<string, string> = {};
    if (!country) fieldErrors.country = t('auth.validation.required');
    for (const k of ['name', 'email', 'company_name'] as const) {
        if (!body[k]) fieldErrors[k] = t('auth.validation.required');
    }
    if ([...body.password].length < PASSWORD_MIN) {
        fieldErrors.password = t('auth.validation.passwordMin');
    }
    if (form.get('accept_terms') !== 'on') {
        fieldErrors.accept_terms = t('auth.validation.terms');
    }
    if (Object.keys(fieldErrors).length > 0) {
        return {
            ok: false,
            code: 'VALIDATION_ERROR',
            message: t('auth.validation.summary', {
                count: Object.keys(fieldErrors).length,
            }),
            fieldErrors,
        };
    }

    let created: SignupResponse;
    try {
        created = (
            await api<SignupResponse>('/auth/signup', {
                method: 'POST',
                auth: 'none',
                captcha: field(form, 'cf-turnstile-response'),
                body,
            })
        ).data;
    } catch (err) {
        const res = await runAction(() => Promise.reject(err));
        if (res.ok) throw err;
        if (res.code === AUTH_ERROR_CODES.emailTaken) {
            res.fieldErrors = {
                ...res.fieldErrors,
                email: t('auth.slug.taken'),
            };
        }
        return res;
    }
    if (oauth) await clearOAuthSignup();
    if (invite) await clearInviteCookie();
    if (plan) await clearPlanCookie();
    // The provider verified the address: sign in right away.
    if (!created.verification_required) redirect('/login?verified=1');
    await rememberSignup({
        email: created.email || body.email,
        name: body.name,
        company_name: body.company_name,
        country: country,
    });
    redirect('/verify-email/sent');
}

export type ResendState = {
    status: 'sent' | 'error';
    message?: string;
    /** Seconds until the button works again. */
    cooldown: number;
    /** When the state was made, so the countdown restarts on each send. */
    at: number;
};

const RESEND_COOLDOWN = 60;

export async function resendVerificationAction(
    _prev: ResendState | null,
    form: FormData,
): Promise<ResendState> {
    const email = field(form, 'email') || (await signupEmail()) || '';
    const at = Date.now();
    if (!email) {
        return {
            status: 'error',
            message: (await getT())('auth.validation.email'),
            cooldown: 0,
            at,
        };
    }
    const body: ResendVerificationRequest = { email };
    try {
        await api('/auth/resend-verification', {
            method: 'POST',
            auth: 'none',
            body,
        });
        return { status: 'sent', cooldown: RESEND_COOLDOWN, at };
    } catch (err) {
        if (!(err instanceof ApiError)) throw err;
        return {
            status: 'error',
            message: await errorMessage(err),
            cooldown:
                err.status === 429 ? (err.retryAfter ?? RESEND_COOLDOWN) : 0,
            at,
        };
    }
}

export type VerifyEmailState =
    | { status: 'verified'; workspace: string | null; loginUrl: string }
    | {
          status: 'expired' | 'invalid' | 'already' | 'error';
          message?: string;
      };

export async function verifyEmailAction(
    _prev: VerifyEmailState | null,
    form: FormData,
): Promise<VerifyEmailState> {
    const token = field(form, 'token');
    if (!token) return { status: 'invalid' };
    try {
        const r = await api<VerifyEmailResponse>('/auth/verify-email', {
            method: 'POST',
            auth: 'none',
            body: { token },
        });
        return {
            status: 'verified',
            workspace: r.data.tenant?.name ?? null,
            loginUrl: safeLoginUrl(r.data.login_url),
        };
    } catch (err) {
        if (!(err instanceof ApiError)) throw err;
        switch (err.code) {
            case AUTH_ERROR_CODES.verificationExpired:
                return { status: 'expired' };
            case AUTH_ERROR_CODES.verificationInvalid:
                return { status: 'invalid' };
            case AUTH_ERROR_CODES.alreadyVerified:
                return { status: 'already' };
        }
        return { status: 'error', message: await errorMessage(err) };
    }
}

/** Only http(s) URLs leave the page; anything else signs in here. */
function safeLoginUrl(raw: string | undefined): string {
    if (!raw) return '/login?verified=1';
    try {
        const u = new URL(raw);
        if (u.protocol === 'https:' || u.protocol === 'http:') return u.href;
    } catch {
        // Relative or malformed: fall through.
    }
    return safeNext(raw) === '/' ? '/login?verified=1' : safeNext(raw);
}

/**
 * Moves the person to another of their workspaces. Sessions belong to one
 * workspace: at the shared app host the API answers with the target's new
 * session (stored in place of this one); otherwise with a hand-over link
 * to the target's own address (`/auth/handoff`).
 */
export async function switchWorkspaceAction(form: FormData): Promise<void> {
    const r = await api<SwitchWorkspaceResponse>('/auth/switch-workspace', {
        method: 'POST',
        body: { tenant_id: field(form, 'tenant_id') },
    });
    if (r.data.session) {
        await setSessionToken(
            r.data.session.session_token,
            r.data.session.expires_at,
            false,
        );
        redirect(safeNext(field(form, 'next')));
    }
    redirect(safeLoginUrl(r.data.redirect_url));
}

export type ConfirmEmailState =
    { status: 'changed' } | { status: 'invalid'; message?: string };

/** Confirms a new e-mail address from the link sent to it. */
export async function confirmEmailChangeAction(
    _prev: ConfirmEmailState | null,
    form: FormData,
): Promise<ConfirmEmailState> {
    const token = field(form, 'token');
    if (!token) return { status: 'invalid' };
    try {
        await api('/auth/email-change/confirm', {
            method: 'POST',
            auth: 'none',
            workspace: field(form, 'workspace'),
            body: { token },
        });
    } catch (err) {
        if (!(err instanceof ApiError)) throw err;
        return { status: 'invalid', message: await errorMessage(err) };
    }
    // Every session of the account ended, this browser's too.
    await clearSession();
    return { status: 'changed' };
}

/** The language switch on the sign-in screens. */
export async function setLocaleAction(form: FormData): Promise<void> {
    const locale = form.get('locale');
    if (!isLocale(locale)) return;
    (await cookies()).set(LOCALE_COOKIE, locale, {
        sameSite: 'lax',
        path: '/',
        secure: serverConfig().secureCookies,
        maxAge: 60 * 60 * 24 * 365,
    });
}
