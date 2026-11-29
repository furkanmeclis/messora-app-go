import 'server-only';

import { cookies } from 'next/headers';
import { serverConfig } from './config';

/**
 * A sign-up that started with GitHub or Google (the API's signup_required
 * answer): the ticket and the provider's verified address, kept in an
 * HttpOnly cookie on the shared app host for the sign-up form (30 min).
 */
export type OAuthSignup = {
    ticket: string;
    email: string;
    name: string;
    provider: string;
};

const COOKIE = 'messora_oauth_signup';

export async function setOAuthSignup(v: OAuthSignup) {
    (await cookies()).set(COOKIE, JSON.stringify(v), {
        httpOnly: true,
        secure: serverConfig().secureCookies,
        sameSite: 'lax',
        path: '/',
        maxAge: 30 * 60,
    });
}

export async function getOAuthSignup(): Promise<OAuthSignup | null> {
    const raw = (await cookies()).get(COOKIE)?.value;
    if (!raw) return null;
    try {
        const v = JSON.parse(raw) as Partial<OAuthSignup>;
        return typeof v.ticket === 'string' && typeof v.email === 'string'
            ? {
                  ticket: v.ticket,
                  email: v.email,
                  name: v.name ?? '',
                  provider: v.provider ?? '',
              }
            : null;
    } catch {
        return null;
    }
}

export async function clearOAuthSignup() {
    (await cookies()).delete({ name: COOKIE, path: '/' });
}
