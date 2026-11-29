import { headers } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { api, ApiError } from '@/lib/server/api';
import { requestOrigin } from '@/lib/server/tenant-host';
import { safeNext } from '@/lib/server/actions';
import {
    clearMfaToken,
    setMfaToken,
    setSessionToken,
} from '@/lib/server/session';
import { setOAuthSignup } from '@/lib/server/oauth';
import { isProvider } from '@/lib/auth/providers';
import type { Schemas } from '@/lib/types';

/**
 * Where GitHub and Google send the browser back (the shared app host): the
 * API exchanges the code and says what follows — a session here, the TOTP
 * step, a hand-over to a Kurumsal address, back to Account → Security
 * after linking, or sign-up with the provider's verified address.
 */
export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ provider: string }> },
) {
    const { provider } = await params;
    const origin = requestOrigin(await headers());
    const sp = req.nextUrl.searchParams;
    const fail = (code: string) =>
        NextResponse.redirect(
            `${origin}/login?oauth_error=${encodeURIComponent(code)}`,
            303,
        );
    if (!isProvider(provider)) return fail('generic');
    const code = sp.get('code');
    const state = sp.get('state');
    if (sp.get('error')) return fail('denied');
    if (!code || !state) return fail('OAUTH_STATE_INVALID');
    let r: Schemas['OAuthResult'];
    try {
        r = (
            await api<Schemas['OAuthResult']>(
                `/auth/oauth/${provider}/callback`,
                { method: 'POST', auth: 'none', body: { code, state } },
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
            return NextResponse.redirect(`${origin}${next}`, 303);
        case 'mfa_required':
            if (!r.mfa_token) return fail('generic');
            if (r.redirect_url) {
                // The TOTP step continues at the Kurumsal address.
                const u = new URL(r.redirect_url);
                u.searchParams.set('token', r.mfa_token);
                u.searchParams.set('next', next);
                return NextResponse.redirect(u.toString(), 303);
            }
            await setMfaToken(r.mfa_token);
            return NextResponse.redirect(
                `${origin}/login/verify?next=${encodeURIComponent(next)}`,
                303,
            );
        case 'redirect':
        case 'linked':
            if (!r.redirect_url) return fail('generic');
            return NextResponse.redirect(r.redirect_url, 303);
        case 'signup_required':
            if (!r.signup_ticket || !r.email) return fail('generic');
            await setOAuthSignup({
                ticket: r.signup_ticket,
                email: r.email,
                name: r.name ?? '',
                provider,
            });
            return NextResponse.redirect(`${origin}/signup?oauth=1`, 303);
    }
    return fail('generic');
}
