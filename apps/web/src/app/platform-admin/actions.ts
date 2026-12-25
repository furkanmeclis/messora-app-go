'use server';

import QRCode from 'qrcode';
import { revalidatePath } from 'next/cache';
import { field, runAction, safeNext } from '@/lib/server/actions';
import { withNext } from '@/lib/safe-next';
import { papi } from '@/lib/server/platform';
import {
    clearPlatformMfaToken,
    getPlatformMfaToken,
    setPlatformMfaToken,
    setPlatformToken,
} from '@/lib/server/session';
import { getT } from '@/i18n/server';
import type { ActionResult, Schemas } from '@/lib/types';

/*
 * Server actions of the platform admin panel. They run on the admin host
 * and call /api/v1/platform/* with the platform session.
 */

type Detail = Schemas['PlatformTenantDetail'];

/**
 * Where the sign-in forms go next. They navigate themselves: a redirect
 * from a server action renders its target inside the action's response,
 * past the edge proxy that maps the admin host to this route segment.
 */
type Next = ActionResult<{ to: string }>;
const go = (to: string): Next => ({ ok: true, data: { to } });

function refresh() {
    revalidatePath('/platform-admin', 'layout');
}

// ── Sign-in ──────────────────────────────────────────────────────────────

export async function platformLoginAction(
    _prev: Next | null,
    form: FormData,
): Promise<Next> {
    const next = safeNext(field(form, 'next'));
    const res = await runAction(
        async () =>
            (
                await papi<Schemas['PlatformLoginResult']>(
                    '/platform/auth/login',
                    {
                        method: 'POST',
                        auth: 'none',
                        body: {
                            email: field(form, 'email'),
                            password: String(form.get('password') ?? ''),
                        },
                    },
                )
            ).data,
    );
    if (!res.ok) return res;
    if (res.data.status === 'mfa_required' && res.data.mfa_token) {
        await setPlatformMfaToken(res.data.mfa_token);
        return go(withNext('/login/verify', next));
    }
    if (res.data.session)
        await setPlatformToken(res.data.session.session_token);
    return go(next);
}

export async function platformVerifyAction(
    _prev: Next | null,
    form: FormData,
): Promise<Next> {
    const next = safeNext(field(form, 'next'));
    const token = await getPlatformMfaToken();
    if (!token) return go(withNext('/login', next));
    const code = field(form, 'code');
    const recovery = field(form, 'recovery_code');
    const res = await runAction(
        async () =>
            (
                await papi<Schemas['PlatformSessionCreated']>(
                    '/platform/auth/login/mfa',
                    {
                        method: 'POST',
                        auth: 'none',
                        body: recovery
                            ? {
                                  mfa_token: token,
                                  recovery_code: recovery.toLowerCase(),
                              }
                            : { mfa_token: token, code },
                    },
                )
            ).data,
    );
    if (!res.ok) {
        if (res.code === 'MFA_EXPIRED') {
            await clearPlatformMfaToken();
            return go(withNext('/login', next));
        }
        return res;
    }
    await setPlatformToken(res.data.session_token);
    await clearPlatformMfaToken();
    return go(next);
}

/**
 * Completes a passkey sign-in with the authenticator's answer. A passkey is
 * both factors, so no code step follows.
 */
export async function platformPasskeyLoginAction(
    ceremonyToken: string,
    credential: Record<string, unknown>,
    next: string,
): Promise<Next> {
    const res = await runAction(
        async () =>
            (
                await papi<Schemas['PlatformSessionCreated']>(
                    '/platform/auth/passkey/login',
                    {
                        method: 'POST',
                        auth: 'none',
                        body: { ceremony_token: ceremonyToken, credential },
                    },
                )
            ).data,
    );
    if (!res.ok) return res;
    await setPlatformToken(res.data.session_token);
    await clearPlatformMfaToken();
    return go(safeNext(next));
}

export async function bootstrapAction(
    _prev: Next | null,
    form: FormData,
): Promise<Next> {
    const res = await runAction(
        async () =>
            (
                await papi<Schemas['PlatformSessionCreated']>(
                    '/platform/auth/bootstrap',
                    {
                        method: 'POST',
                        auth: 'none',
                        body: {
                            token: field(form, 'token'),
                            name: field(form, 'name'),
                            email: field(form, 'email'),
                            password: String(form.get('password') ?? ''),
                        },
                    },
                )
            ).data,
    );
    if (!res.ok) return res;
    await setPlatformToken(res.data.session_token);
    return go('/enroll');
}

export async function startEnrollAction(): Promise<
    ActionResult<{ secret: string; qr: string }>
> {
    return runAction(async () => {
        const r = await papi<Schemas['TotpSetup']>('/platform/me/mfa/totp', {
            method: 'POST',
        });
        const qr = await QRCode.toDataURL(r.data.otpauth_uri, {
            margin: 1,
            width: 220,
        });
        return { secret: r.data.secret, qr };
    });
}

export async function confirmEnrollAction(
    _prev: ActionResult<string[]> | null,
    form: FormData,
): Promise<ActionResult<string[]>> {
    return runAction(
        async () =>
            (
                await papi<Schemas['RecoveryCodes']>(
                    '/platform/me/mfa/totp/confirm',
                    { method: 'POST', body: { code: field(form, 'code') } },
                )
            ).data.codes,
    );
}

// ── Companies ────────────────────────────────────────────────────────────

export async function createTenantAction(
    body: Schemas['CreatePlatformTenantRequest'],
): Promise<ActionResult<Schemas['PlatformTenantCreated']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<Schemas['PlatformTenantCreated']>(
                    '/platform/tenants',
                    { method: 'POST', body },
                )
            ).data,
        t('platform.tenants.created'),
    );
    refresh();
    return r;
}

export async function updateTenantAction(
    id: string,
    body: Schemas['UpdatePlatformTenantRequest'],
): Promise<ActionResult<Detail>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<Detail>(`/platform/tenants/${id}`, {
                    method: 'PATCH',
                    body,
                })
            ).data,
        t('platform.tenant.saved'),
    );
    refresh();
    return r;
}

export async function suspendTenantAction(
    id: string,
    reason: string,
): Promise<ActionResult<Detail>> {
    const r = await runAction(
        async () =>
            (
                await papi<Detail>(`/platform/tenants/${id}/suspend`, {
                    method: 'POST',
                    body: { reason },
                })
            ).data,
    );
    refresh();
    return r;
}

export async function unsuspendTenantAction(
    id: string,
): Promise<ActionResult<Detail>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<Detail>(`/platform/tenants/${id}/unsuspend`, {
                    method: 'POST',
                })
            ).data,
        t('platform.tenant.unsuspended'),
    );
    refresh();
    return r;
}

export async function inviteOwnerAction(
    id: string,
    email: string,
): Promise<ActionResult<Schemas['OwnerInvitation']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<Schemas['OwnerInvitation']>(
                    `/platform/tenants/${id}/owner-invitations`,
                    { method: 'POST', body: { email } },
                )
            ).data,
        t('platform.tenant.invited'),
    );
    refresh();
    return r;
}

export async function addDomainAction(
    id: string,
    hostname: string,
): Promise<ActionResult<Schemas['PlatformDomain']>> {
    const r = await runAction(
        async () =>
            (
                await papi<Schemas['PlatformDomain']>(
                    `/platform/tenants/${id}/domains`,
                    { method: 'POST', body: { hostname } },
                )
            ).data,
    );
    refresh();
    return r;
}

/**
 * Turns on (or renames) a Kurumsal company's own sub-domain
 * `<slug>.<base>`; other plans work at the shared app host only.
 */
export async function setSubdomainAction(
    id: string,
    slug: string,
): Promise<ActionResult> {
    const t = await getT();
    const r = await runAction(
        () =>
            papi(`/platform/tenants/${id}/subdomain`, {
                method: 'PUT',
                body: slug ? { slug } : {},
            }).then(() => undefined),
        t('platform.tenant.subdomainSaved'),
    );
    refresh();
    return r;
}

export async function domainAction(
    domainId: string,
    op: 'verify' | 'primary' | 'delete',
): Promise<ActionResult> {
    const r = await runAction(() =>
        (op === 'delete'
            ? papi(`/platform/domains/${domainId}`, { method: 'DELETE' })
            : papi(`/platform/domains/${domainId}/${op}`, { method: 'POST' })
        ).then(() => undefined),
    );
    refresh();
    return r;
}

export async function startSupportAction(
    id: string,
    body: Schemas['StartSupportSessionRequest'],
): Promise<ActionResult<Schemas['SupportSessionStarted']>> {
    const r = await runAction(
        async () =>
            (
                await papi<Schemas['SupportSessionStarted']>(
                    `/platform/tenants/${id}/support-sessions`,
                    { method: 'POST', body },
                )
            ).data,
    );
    refresh();
    return r;
}

export async function endSupportAction(id: string): Promise<ActionResult> {
    const t = await getT();
    const r = await runAction(
        () =>
            papi(`/platform/support-sessions/${id}/end`, {
                method: 'POST',
            }).then(() => undefined),
        t('platform.support.ended'),
    );
    refresh();
    return r;
}

// ── Accounts ─────────────────────────────────────────────────────────────

export async function userAction(
    id: string,
    op: 'disable' | 'enable' | 'force-password-reset',
): Promise<ActionResult> {
    const t = await getT();
    const r = await runAction(
        () =>
            papi(`/platform/users/${id}/${op}`, { method: 'POST' }).then(
                () => undefined,
            ),
        t('platform.user.done'),
    );
    refresh();
    return r;
}

/**
 * Removes the two-factor sign-in of a person who lost their device; the
 * API decides who may, and for whom.
 */
export async function resetTwoFactorAction(
    id: string,
    reason: string,
    identityCheck: string,
    code: string,
): Promise<ActionResult> {
    const r = await runAction(() =>
        papi(`/platform/users/${encodeURIComponent(id)}/reset-two-factor`, {
            method: 'POST',
            body: {
                reason: reason.trim(),
                identity_check: identityCheck.trim(),
                code,
            },
        }).then(() => undefined),
    );
    if (r.ok) refresh();
    return r;
}

// ── Settings ─────────────────────────────────────────────────────────────

export async function updatePlatformSettingsAction(
    body: Schemas['UpdatePlatformSettingsRequest'],
): Promise<ActionResult<Schemas['PlatformSettings']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<Schemas['PlatformSettings']>('/platform/settings', {
                    method: 'PATCH',
                    body,
                })
            ).data,
        t('platform.settings.saved'),
    );
    refresh();
    return r;
}

// ── Lists with "load more" ───────────────────────────────────────────────

export async function loadTenantsAction(
    query: string,
): Promise<ActionResult<{ rows: Schemas['PlatformTenant'][]; next?: string }>> {
    return runAction(async () => {
        const r = await papi<Schemas['PlatformTenant'][]>(
            `/platform/tenants?${query}`,
        );
        return { rows: r.data, next: r.nextCursor };
    });
}

export async function loadAuditAction(
    cursor: string,
): Promise<
    ActionResult<{ rows: Schemas['PlatformAuditLog'][]; next?: string }>
> {
    return runAction(async () => {
        const r = await papi<Schemas['PlatformAuditLog'][]>(
            `/platform/audit-logs?limit=50&cursor=${encodeURIComponent(cursor)}`,
        );
        return { rows: r.data, next: r.nextCursor };
    });
}
