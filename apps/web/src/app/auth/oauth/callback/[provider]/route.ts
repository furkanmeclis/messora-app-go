import { headers } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { api, ApiError } from '@/lib/server/api';
import { requestOrigin } from '@/lib/server/tenant-host';
import { landingPath } from '@/lib/server/landing';
import { safeNext } from '@/lib/server/actions';
import {
    clearMfaToken,
    setMfaToken,
    setSessionToken,
} from '@/lib/server/session';
import { getOAuthBrowser, setOAuthSignup } from '@/lib/server/oauth';
import { moveOnPage, readAppleAnswer } from '@/lib/auth/form-post';
import { isProvider, type Provider } from '@/lib/auth/providers';
import { getT } from '@/i18n/server';
import type { Schemas } from '@/lib/types';

type Params = { params: Promise<{ provider: string }> };
type Answer = { code: string; state: string; browser?: string; name?: string };

/** GitHub and Google send the browser back with a redirect. */
export async function GET(req: NextRequest, { params }: Params) {
    const { provider } = await params;
    const origin = requestOrigin(await headers());
    const sp = req.nextUrl.searchParams;
    const code = sp.get('code');
    const state = sp.get('state');
    let to: string;
    if (!isProvider(provider) || provider === 'apple') {
        to = failure(origin, 'generic');
    } else if (sp.get('error')) {
        to = failure(origin, 'denied');
    } else if (!code || !state) {
        to = failure(origin, 'OAUTH_STATE_INVALID');
    } else {
        to = await finish(origin, provider, { code, state });
    }
    return NextResponse.redirect(to, 303);
}

/**
 * Apple sends the browser back with a cross-site form post. No cookie of the
 * panel's session is read here; the API checks the state (single use) and the
 * browser it belongs to (lib/server/oauth.ts).
 */
export async function POST(req: NextRequest, { params }: Params) {
    const { provider } = await params;
    if (provider !== 'apple') return new NextResponse(null, { status: 405 });
    const origin = requestOrigin(await headers());
    const form = await req.formData().catch(() => null);
    const answer = form ? readAppleAnswer(form) : { kind: 'invalid' as const };
    let to: string;
    if (answer.kind === 'denied') {
        to = failure(origin, 'denied');
    } else if (answer.kind === 'invalid') {
        to = failure(origin, 'OAUTH_STATE_INVALID');
    } else {
        to = await finish(origin, provider, {
            code: answer.code,
            state: answer.state,
            name: answer.name,
            browser: await getOAuthBrowser(),
        });
    }
    const t = await getT();
    return new NextResponse(moveOnPage(to, t('signin.oauth.moveOn')), {
        headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
        },
    });
}

const failure = (origin: string, code: string) =>
    `${origin}/login?oauth_error=${encodeURIComponent(code)}`;

/**
 * Finishes the sign-in at the shared app host: the API exchanges the code and
 * says what follows — a session here, the TOTP step, a hand-over to a
 * Kurumsal address, back to Account → Security after linking, or sign-up with
 * the provider's verified address. Returns where the browser goes next.
 */
async function finish(
    origin: string,
    provider: Provider,
    body: Answer,
): Promise<string> {
    const fail = (code: string) => failure(origin, code);
    let r: Schemas['OAuthResult'];
    try {
        r = (
            await api<Schemas['OAuthResult']>(
                `/auth/oauth/${provider}/callback`,
                { method: 'POST', auth: 'none', body },
            )
        ).data;
    } catch (err) {
        return fail(err instanceof ApiError ? err.code : 'generic');
    }
    const next = safeNext(r.next ?? '/');
    switch (r.status) {
        case 'authenticated':
            if (!r.session) return fail('generic');
            await setSessionToken(
                r.session.session_token,
                r.session.expires_at,
            );
            await clearMfaToken();
            return `${origin}${await landingPath(r.session.session_token, next)}`;
        case 'mfa_required':
            if (!r.mfa_token) return fail('generic');
            if (r.redirect_url) {
                // The TOTP step continues at the Kurumsal address.
                const u = new URL(r.redirect_url);
                u.searchParams.set('token', r.mfa_token);
                u.searchParams.set('next', next);
                return u.toString();
            }
            await setMfaToken(r.mfa_token);
            return `${origin}/login/verify?next=${encodeURIComponent(next)}`;
        case 'redirect':
        case 'linked':
            if (!r.redirect_url) return fail('generic');
            return r.redirect_url;
        case 'signup_required':
            if (!r.signup_ticket || !r.email) return fail('generic');
            await setOAuthSignup({
                ticket: r.signup_ticket,
                email: r.email,
                name: r.name ?? '',
                provider,
                privateEmail: r.private_email,
            });
            return `${origin}/signup?oauth=1`;
    }
    return fail('generic');
}
