import { serverConfig } from './config-core';
import { platformHostKind } from '@/lib/platform-host';

/**
 * Whether a workspace's own address (its sub-domain or custom domain) is
 * served. Only Kurumsal workspaces have own addresses; every other
 * workspace works at the shared app host, and its old address sends the
 * browser there (docs/PHASE-17.md §5.14). The Go API decides: at such an
 * address it answers every API call with 404 TENANT_HOST_NOT_IN_PLAN and
 * the shared address. The answer is kept per host for 30 seconds.
 */

const TTL_MS = 30_000;
const MAX_HOSTS = 2_000;
type HostStatus = {
    /** The shared app host's origin: the plan has no own addresses. */
    shared: string | null;
    /** No workspace has this address at all. */
    unknown: boolean;
};
const cache = new Map<string, HostStatus & { expires: number }>();

/** Code of the API's answer at an address the plan does not include. */
export const HOST_NOT_IN_PLAN = 'TENANT_HOST_NOT_IN_PLAN';
/** Code of the API's answer at an address no workspace has. */
export const TENANT_NOT_FOUND = 'TENANT_NOT_FOUND';

/**
 * The shared app host's origin when host is a workspace address whose
 * plan has no own addresses, else null (also when the API cannot tell).
 */
export async function sharedOriginFor(
    host: string,
    base: string,
): Promise<string | null> {
    return (await hostStatus(host, base)).shared;
}

/**
 * What the API says about a workspace address: served, moved to the shared
 * app host, or unknown (no workspace has it: a made-up sub-domain). When
 * the API cannot tell, the address counts as served.
 */
export async function hostStatus(
    host: string,
    base: string,
): Promise<HostStatus> {
    const served: HostStatus = { shared: null, unknown: false };
    if (!base || platformHostKind(host, base) !== 'workspace') return served;
    const key = host.toLowerCase();
    const hit = cache.get(key);
    if (hit && hit.expires > Date.now())
        return { shared: hit.shared, unknown: hit.unknown };
    let shared: string | null = null;
    let unknown = false;
    try {
        const { apiInternalUrl, bffSharedSecret } = serverConfig();
        const res = await fetch(`${apiInternalUrl}/api/v1/auth/capabilities`, {
            headers: {
                Accept: 'application/json',
                'X-Messora-BFF': bffSharedSecret,
                'X-Messora-Tenant-Host': key,
            },
            cache: 'no-store',
            signal: AbortSignal.timeout(3_000),
        });
        if (res.status === 404) {
            const body = (await res.json().catch(() => null)) as {
                error?: {
                    code?: string;
                    details?: { field?: string; message?: string }[];
                };
            } | null;
            if (body?.error?.code === TENANT_NOT_FOUND) unknown = true;
            if (body?.error?.code === HOST_NOT_IN_PLAN) {
                const url = body.error.details?.find(
                    (d) => d.field === 'shared_url',
                )?.message;
                shared =
                    url && /^https?:\/\/[a-z0-9.:-]+$/i.test(url) ? url : null;
            }
        } else {
            await res.body?.cancel();
        }
    } catch {
        // Unknown (the API is unreachable or slow): let the page answer, and
        // do not ask again for a few seconds.
        const last: HostStatus = {
            shared: hit?.shared ?? null,
            unknown: hit?.unknown ?? false,
        };
        cache.set(key, { ...last, expires: Date.now() + 5_000 });
        return last;
    }
    if (cache.size >= MAX_HOSTS) cache.clear();
    cache.set(key, { shared, unknown, expires: Date.now() + TTL_MS });
    return { shared, unknown };
}
