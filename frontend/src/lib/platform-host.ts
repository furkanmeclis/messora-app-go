/**
 * The platform's own addresses. Every workspace is used at the shared app
 * host `app.<base>`; Kurumsal workspaces also at `<slug>.<base>` and their
 * custom domains; the platform admin panel lives at `admin.<base>`. The base domain comes from
 * MESSORA_BASE_DOMAIN (or TENANT_BASE_DOMAIN, the API's name for it).
 */

/** The configured base domain, lower case, without dots around it. */
export function configuredBaseDomain(
    env: Record<string, string | undefined> = process.env,
): string {
    return (env.MESSORA_BASE_DOMAIN || env.TENANT_BASE_DOMAIN || '')
        .trim()
        .toLowerCase()
        .replace(/^\.+|\.+$/g, '');
}

/** The internal route segment the admin host is served from. */
export const PLATFORM_SEGMENT = '/platform-admin';

/** Host name without port, lower case. */
function hostName(host: string): string {
    return host.trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
}

/** Whether host (with or without port) is the admin panel's address. */
export function isAdminHost(host: string | null | undefined, base: string) {
    return !!host && !!base && hostName(host) === `admin.${base}`;
}

/**
 * What host is (docs/PHASE-17.md §5.14): the admin panel, the shared app
 * host `app.<base>` (every workspace; the public sign-in and sign-up
 * address), the bare domain and `www.` (the marketing site in front of
 * the app), the webhook host, or a workspace's own address (a Kurumsal
 * sub-domain or custom domain). Without a base domain every host is a
 * workspace address.
 */
export type PlatformHostKind =
    'admin' | 'shared' | 'platform' | 'hooks' | 'workspace';

export function platformHostKind(
    host: string | null | undefined,
    base: string,
): PlatformHostKind {
    const name = host ? hostName(host) : '';
    if (!base) return 'workspace';
    switch (name) {
        case `admin.${base}`:
            return 'admin';
        case `app.${base}`:
            return 'shared';
        case base:
        case `www.${base}`:
            return 'platform';
        case `hooks.${base}`:
            return 'hooks';
    }
    return 'workspace';
}

/** Whether host is the shared app host (`app.<base>`). */
export function isSharedHost(host: string | null | undefined, base: string) {
    return platformHostKind(host, base) === 'shared';
}

/**
 * The CSP source matching every workspace address (their logos appear on
 * the workspace picker): `https://*.messora.tech`, with the port of a
 * development stack.
 */
export function workspaceImageSource(
    host: string,
    https: boolean,
    base: string,
): string {
    if (!base || !/^[a-z0-9.-]+$/.test(base)) return '';
    const port = /:(\d{1,5})$/.exec(host.trim())?.[1];
    return `${https ? 'https' : 'http'}://*.${base}${port ? ':' + port : ''}`;
}
