import 'server-only';

import { cookies } from 'next/headers';
import { cleanInvite } from '@/lib/referrals';
import { cleanPlan } from '@/lib/signup-plan';
import { serverConfig } from './config';

/**
 * The invitation code of a sign-up link (?invite=CODE), kept while the
 * person signs up with GitHub or Google (the provider's round trip drops
 * the query): an HttpOnly cookie on the shared app host for 30 minutes.
 */
const COOKIE = 'messora_invite';

/** The plan chosen on the website (?plan=KEY), kept the same way. */
const PLAN_COOKIE = 'messora_signup_plan';

async function keep(name: string, value: string) {
    (await cookies()).set(name, value, {
        httpOnly: true,
        secure: serverConfig().secureCookies,
        sameSite: 'lax',
        path: '/',
        maxAge: 30 * 60,
    });
}

export async function setInviteCookie(code: string) {
    const c = cleanInvite(code);
    if (c) await keep(COOKIE, c);
}

export async function getInviteCookie(): Promise<string | undefined> {
    return cleanInvite((await cookies()).get(COOKIE)?.value);
}

export async function clearInviteCookie() {
    (await cookies()).delete({ name: COOKIE, path: '/' });
}

/** Keeps the chosen plan, or forgets an earlier choice without one. */
export async function setPlanCookie(plan: string | null) {
    const p = cleanPlan(plan);
    if (p) await keep(PLAN_COOKIE, p);
    else await clearPlanCookie();
}

export async function getPlanCookie(): Promise<string | undefined> {
    return cleanPlan((await cookies()).get(PLAN_COOKIE)?.value);
}

export async function clearPlanCookie() {
    (await cookies()).delete({ name: PLAN_COOKIE, path: '/' });
}
