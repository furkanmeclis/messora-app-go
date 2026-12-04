import 'server-only';

import { cookies } from 'next/headers';
import { serverConfig } from './config';

/**
 * A sign-up that started with GitHub, Google or Apple (the API's signup_required
 * answer): the ticket and the provider's verified address, kept in an
 * HttpOnly cookie on the shared app host for the sign-up form (30 min).
 */
export type OAuthSignup = {
    ticket: string;
    email: string;
    name: string;
    provider: string;
    /** The address is Apple's relay: the person hides their own. */
    privateEmail?: boolean;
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
                  privateEmail: v.privateEmail === true,
              }
            : null;
    } catch {
        return null;
    }
}

/**
 * Ties an Apple sign-in to this browser. Apple answers with a cross-site form
 * post, which carries no SameSite=Lax cookies and which any site could
 * imitate, so a random value in a SameSite=None cookie must come back with it
 * (the API compares it with the one the sign-in started with). Tabs share the
 * value; on its own it opens nothing.
 */
const BROWSER_COOKIE = '__Host-messora_oauth';

export async function startOAuthBrowser(
    provider: string,
): Promise<string | undefined> {
    if (provider !== 'apple') return undefined;
    const value =
        (await getOAuthBrowser()) ??
        Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString(
            'base64url',
        );
    (await cookies()).set(BROWSER_COOKIE, value, {
        httpOnly: true,
        // SameSite=None needs Secure; Apple's return address is https anyway.
        secure: true,
        sameSite: 'none',
        path: '/',
        maxAge: 15 * 60,
    });
    return value;
}

export async function getOAuthBrowser(): Promise<string | undefined> {
    const v = (await cookies()).get(BROWSER_COOKIE)?.value;
    return v && /^[\w-]{32,128}$/.test(v) ? v : undefined;
}

export async function clearOAuthSignup() {
    (await cookies()).delete({ name: COOKIE, path: '/' });
}
