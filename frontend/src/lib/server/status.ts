import 'server-only';

import { headers } from 'next/headers';
import { serverConfig } from './config';
import { configuredBaseDomain } from '@/lib/platform-host';
import type { Schemas } from '@/lib/types';

export type PublicStatus = Schemas['PublicStatus'];

/**
 * The public status (GET /api/v1/status, anonymous, no envelope), or null
 * when the API does not answer quickly: the pages that show it (the
 * sign-in banner) never fail because of it.
 */
export async function publicStatus(
    timeoutMs = 1500,
): Promise<PublicStatus | null> {
    try {
        const { apiInternalUrl, bffSharedSecret } = serverConfig();
        const res = await fetch(`${apiInternalUrl}/api/v1/status`, {
            // The panel's secret: the API does not count these calls
            // against the per-address limit (they all come from here).
            headers: {
                Accept: 'application/json',
                'X-Messora-BFF': bffSharedSecret,
            },
            // The API caches it for 30 s itself.
            cache: 'no-store',
            signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) return null;
        const body = (await res.json()) as PublicStatus;
        return body && typeof body.status === 'string' ? body : null;
    } catch {
        return null;
    }
}

/**
 * The public status page (status.<base domain>), or null without a base
 * domain. It uses the scheme the browser came with.
 */
export async function statusPageURL(): Promise<string | null> {
    const base = configuredBaseDomain();
    if (!base) return null;
    const h = await headers();
    const proto = (h.get('x-forwarded-proto') ?? 'https').split(',')[0]?.trim();
    return `${proto === 'http' ? 'http' : 'https'}://status.${base}`;
}
