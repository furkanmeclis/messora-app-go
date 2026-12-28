import 'server-only';

import { cookies } from 'next/headers';
import { serverConfig } from './config';
import { PASSKEY_OFFER_COOKIE } from '@/lib/auth/passkey-offer';

/**
 * The session token lives only in an HttpOnly cookie; browser JavaScript can
 * never read it. On HTTPS the `__Host-` prefix pins it to this origin.
 */
function names() {
    const secure = serverConfig().secureCookies;
    return {
        secure,
        session: secure ? '__Host-messora_session' : 'messora_session',
        mfa: secure ? '__Host-messora_mfa' : 'messora_mfa',
        // The platform admin panel (admin host) has cookies of its own.
        platform: secure ? '__Host-messora_platform' : 'messora_platform',
        platformMfa: secure
            ? '__Host-messora_platform_mfa'
            : 'messora_platform_mfa',
        // Which browser this is, for sign-ins without a code on devices the
        // account used before (docs/SIGN_IN.md). Outlives the session.
        device: secure ? '__Host-messora_device' : 'messora_device',
        emailCode: secure ? '__Host-messora_email_code' : 'messora_email_code',
    };
}

const base = (secure: boolean) =>
    ({
        httpOnly: true,
        secure,
        sameSite: 'lax',
        path: '/',
    }) as const;

export async function getSessionToken(): Promise<string | undefined> {
    return (await cookies()).get(names().session)?.value;
}

/**
 * Stores the session. Unless `persistent` ("keep me signed in"), the
 * cookie has no expiry and the browser drops it when it closes; the API
 * session still ends at `expiresAt` either way.
 */
export async function setSessionToken(
    token: string,
    expiresAt: string,
    persistent = true,
) {
    const n = names();
    (await cookies()).set(n.session, token, {
        ...base(n.secure),
        ...(persistent ? { expires: new Date(expiresAt) } : {}),
    });
}

/** Remembers whether the pending sign-in asked to stay signed in. */
const REMEMBER_COOKIE = 'messora_remember';

export async function setRememberChoice(remember: boolean, maxAge = 300) {
    const n = names();
    (await cookies()).set(REMEMBER_COOKIE, remember ? '1' : '0', {
        ...base(n.secure),
        maxAge,
    });
}

export async function takeRememberChoice(): Promise<boolean> {
    const jar = await cookies();
    const v = jar.get(REMEMBER_COOKIE)?.value;
    if (v !== undefined) jar.delete({ name: REMEMBER_COOKIE, path: '/' });
    return v !== '0';
}

export async function clearSession() {
    const n = names();
    const jar = await cookies();
    jar.delete({ name: n.session, path: '/' });
    jar.delete({ name: n.mfa, path: '/' });
    jar.delete({ name: n.emailCode, path: '/' });
    jar.delete({ name: n.platform, path: '/' });
    jar.delete({ name: n.platformMfa, path: '/' });
}

// ── Platform admin panel ────────────────────────────────────────────────

export async function getPlatformToken(): Promise<string | undefined> {
    return (await cookies()).get(names().platform)?.value;
}

/** The platform session lives until the browser closes (12 h at most). */
export async function setPlatformToken(token: string) {
    const n = names();
    (await cookies()).set(n.platform, token, base(n.secure));
}

export async function setPlatformMfaToken(token: string) {
    const n = names();
    (await cookies()).set(n.platformMfa, token, {
        ...base(n.secure),
        maxAge: 300,
    });
}

export async function getPlatformMfaToken(): Promise<string | undefined> {
    return (await cookies()).get(names().platformMfa)?.value;
}

export async function clearPlatformMfaToken() {
    (await cookies()).delete({ name: names().platformMfa, path: '/' });
}

/** Platform cookie names, for the edge proxy's signed-in check. */
export function platformCookieNames() {
    return ['__Host-messora_platform', 'messora_platform'];
}

/** Pending second-factor challenge between the password and code steps. */
export async function setMfaToken(token: string) {
    const n = names();
    (await cookies()).set(n.mfa, token, { ...base(n.secure), maxAge: 300 });
}

export async function getMfaToken(): Promise<string | undefined> {
    return (await cookies()).get(names().mfa)?.value;
}

export async function clearMfaToken() {
    (await cookies()).delete({ name: names().mfa, path: '/' });
}

// ── The code sent by e-mail (docs/SIGN_IN.md) ───────────────────────────

const DEVICE_MAX_AGE = 180 * 24 * 60 * 60;

export async function getDeviceToken(): Promise<string | undefined> {
    return (await cookies()).get(names().device)?.value;
}

export async function setDeviceToken(token: string) {
    const n = names();
    (await cookies()).set(n.device, token, {
        ...base(n.secure),
        maxAge: DEVICE_MAX_AGE,
    });
}

/** A sign-in waiting for its e-mailed code, between the two pages. */
export type PendingEmailCode = {
    token: string;
    /** Shown on the page ("we sent a code to …"). */
    email: string;
    sent: boolean;
    /** When a new code may be sent (ms). */
    resendAt: number;
};

export async function setPendingEmailCode(p: PendingEmailCode) {
    const n = names();
    (await cookies()).set(n.emailCode, JSON.stringify(p), {
        ...base(n.secure),
        maxAge: 30 * 60,
    });
}

export async function getPendingEmailCode(): Promise<PendingEmailCode | null> {
    const raw = (await cookies()).get(names().emailCode)?.value;
    try {
        const p = JSON.parse(raw ?? '') as Partial<PendingEmailCode>;
        if (typeof p.token !== 'string' || typeof p.email !== 'string')
            return null;
        return {
            token: p.token,
            email: p.email,
            sent: p.sent === true,
            resendAt: typeof p.resendAt === 'number' ? p.resendAt : 0,
        };
    } catch {
        return null;
    }
}

export async function clearPendingEmailCode() {
    (await cookies()).delete({ name: names().emailCode, path: '/' });
}

/**
 * Marks a sign-in with a password: the panel offers a passkey once
 * (components/passkey-offer.tsx, which removes it). No secret in it.
 */
export async function offerPasskey() {
    (await cookies()).set(PASSKEY_OFFER_COOKIE, '1', {
        ...base(names().secure),
        httpOnly: false,
        maxAge: 10 * 60,
    });
}

/** Cookie name, for the edge proxy's signed-in check. */
export function sessionCookieNames() {
    return ['__Host-messora_session', 'messora_session'];
}
