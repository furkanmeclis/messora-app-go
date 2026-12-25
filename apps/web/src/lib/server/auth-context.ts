import 'server-only';

import { cache } from 'react';
import { serverConfig } from './config';
import { cookies, headers } from 'next/headers';
import { api, ApiError } from './api';
import { getAppearance } from './appearance';
import type { Schemas } from '@/lib/types';
import { legalLinks } from '@/lib/auth/contracts';
import { tenantSlugFromHost } from '@/lib/auth/tenant-host';
import { configuredBaseDomain } from '@/lib/platform-host';

export type AuthTenant = {
    slug: string;
    /** The workspace's name, or its address when it has none yet. */
    name: string;
    /** Same-origin logo URL, when the workspace uploaded one. */
    logoUrl: string | null;
};

export type AuthContext = {
    /** Set when the page is opened on a workspace address. */
    tenant: AuthTenant | null;
    /** e.g. messora.tech; workspace addresses are <slug>.<baseDomain>. */
    baseDomain: string;
};

/** What a new account was created with (never the password). */
const SIGNUP_COOKIE = 'messora_signup';

export type SignupDraft = {
    email: string;
    name: string;
    company_name: string;
    country: string;
};

/**
 * Keeps what was typed until the first sign-in: "check your e-mail" names
 * the address, the sign-in fills it in, and signing up again after a typo
 * starts from the same answers. Readable by the server only.
 */
export async function rememberSignup(draft: SignupDraft) {
    (await cookies()).set(SIGNUP_COOKIE, JSON.stringify(draft), {
        httpOnly: true,
        secure: serverConfig().secureCookies,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
    });
}

export async function signupDraft(): Promise<SignupDraft | null> {
    const raw = (await cookies()).get(SIGNUP_COOKIE)?.value;
    if (!raw) return null;
    try {
        const d = JSON.parse(raw) as Record<string, unknown>;
        const text = (k: string) => (typeof d[k] === 'string' ? d[k] : '');
        return {
            email: text('email'),
            name: text('name'),
            company_name: text('company_name'),
            country: text('country'),
        };
    } catch {
        return null;
    }
}

export async function clearSignupCookies() {
    (await cookies()).delete(SIGNUP_COOKIE);
}

/** The address "check your e-mail" talks about, if this browser signed up. */
export async function signupEmail(): Promise<string | null> {
    return (await signupDraft())?.email || null;
}

type Capabilities = Schemas['AuthCapabilities'];

/**
 * What the sign-in screens may offer. When the API cannot be reached the
 * page still renders (its form then reports the problem) instead of
 * failing as a whole.
 */
export const getCapabilities = cache(async (): Promise<Capabilities> => {
    try {
        return (await api<Capabilities>('/auth/capabilities', { auth: 'none' }))
            .data;
    } catch {
        return {
            password_reset: true,
            signup_enabled: true,
            links: { ...legalLinks('tr'), help: '', support: '' },
        };
    }
});

export type WorkspaceState = 'ok' | 'suspended' | 'unknown';

/**
 * Whether this address serves a workspace: a suspended company's addresses
 * answer 403 TENANT_SUSPENDED and unknown ones 404 TENANT_NOT_FOUND for
 * every workspace endpoint (the platform hosts serve none, which is fine).
 */
export const getWorkspaceState = cache(async (): Promise<WorkspaceState> => {
    try {
        await api('/invitations/lookup', {
            method: 'POST',
            auth: 'none',
            body: { token: 'msi_probe-probe-probe-probe' },
        });
        return 'ok';
    } catch (err) {
        if (err instanceof ApiError) {
            if (err.code === 'TENANT_SUSPENDED') return 'suspended';
            if (err.code === 'TENANT_NOT_FOUND') return 'unknown';
        }
        return 'ok';
    }
});

/** The domain workspaces live under (MESSORA_BASE_DOMAIN / TENANT_BASE_DOMAIN). */
export function baseDomain(): string {
    return configuredBaseDomain() || 'messora.tech';
}

/**
 * Who the sign-in screens are for. On `acme.messora.tech` that is the Acme
 * workspace: the API answers /appearance for the workspace the address
 * belongs to, so its name and logo come from there.
 */
export const getAuthContext = cache(async (): Promise<AuthContext> => {
    const h = await headers();
    const domain = baseDomain();
    const host = h.get('x-forwarded-host')?.split(',')[0] ?? h.get('host');
    const slug = tenantSlugFromHost(host, domain);
    if (!slug) return { tenant: null, baseDomain: domain };
    const a = await getAppearance();
    const named = a.organization_name && a.organization_name !== 'Messora';
    const v = encodeURIComponent(a.logo?.version ?? '');
    return {
        baseDomain: domain,
        tenant: {
            slug,
            name: named ? a.organization_name : slug,
            logoUrl: a.logo ? `/bff/logo?v=${v}` : null,
        },
    };
});
