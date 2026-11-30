import 'server-only';

import { cookies } from 'next/headers';
import { cleanInvite } from '@/lib/referrals';
import { serverConfig } from './config';

/**
 * The invitation code of a sign-up link (?invite=CODE), kept while the
 * person signs up with GitHub or Google (the provider's round trip drops
 * the query): an HttpOnly cookie on the shared app host for 30 minutes.
 */
const COOKIE = 'messora_invite';

export async function setInviteCookie(code: string) {
    const c = cleanInvite(code);
    if (!c) return;
    (await cookies()).set(COOKIE, c, {
        httpOnly: true,
        secure: serverConfig().secureCookies,
        sameSite: 'lax',
        path: '/',
        maxAge: 30 * 60,
    });
}

export async function getInviteCookie(): Promise<string | undefined> {
    return cleanInvite((await cookies()).get(COOKIE)?.value);
}

export async function clearInviteCookie() {
    (await cookies()).delete({ name: COOKIE, path: '/' });
}
