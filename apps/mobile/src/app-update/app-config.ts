import { Platform } from 'react-native';

import { appVersionHeaders } from '@/api/app-version';
import { apiBaseUrl } from '@/api/host';

import type { PlatformRules } from './version';

const TIMEOUT_MS = 6000;

function isRules(v: unknown): v is PlatformRules {
    if (!v || typeof v !== 'object') return false;
    const r = v as Record<string, unknown>;
    return (
        typeof r.latest_version === 'string' &&
        typeof r.minimum_version === 'string' &&
        typeof r.store_url === 'string'
    );
}

/**
 * This platform's version rules from `GET /mobile/app-config`, or null
 * when the server can't be reached, answers with an error or a body that
 * doesn't parse: an unreachable server never locks anyone out.
 */
export async function fetchPlatformRules(
    origin: string,
    {
        fetchFn = globalThis.fetch,
        platform = Platform.OS,
    }: { fetchFn?: typeof globalThis.fetch; platform?: string } = {},
): Promise<PlatformRules | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
        const res = await fetchFn(`${apiBaseUrl(origin)}/mobile/app-config`, {
            headers: { Accept: 'application/json', ...appVersionHeaders() },
            signal: controller.signal,
        });
        if (!res.ok) return null;
        const body = (await res.json()) as {
            data?: Record<string, unknown>;
        };
        const rules = body?.data?.[platform === 'ios' ? 'ios' : 'android'];
        if (!isRules(rules)) return null;
        return {
            latest_version: rules.latest_version,
            minimum_version: rules.minimum_version,
            store_url: rules.store_url,
            message_tr:
                typeof rules.message_tr === 'string' ? rules.message_tr : '',
            message_en:
                typeof rules.message_en === 'string' ? rules.message_en : '',
        };
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
}
