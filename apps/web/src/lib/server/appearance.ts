import 'server-only';

import { cache } from 'react';
import { headers } from 'next/headers';
import { createHash } from 'node:crypto';
import { api } from './api';
import { getSessionToken } from './session';
import { requestHost } from './tenant-host';
import { LastKnown } from '@/lib/last-known';
import type { Appearance } from '@/lib/types';

export const fallbackAppearance: Appearance = {
    organization_name: 'Messora',
    default_locale: 'en',
    default_timezone: 'UTC',
    date_format: 'dd.MM.yyyy',
    time_format: '24h',
    logo: null,
    setup_completed: true,
};

// Every page needs the appearance, the sign-in page included. For anonymous
// visitors one shared copy per company address and web process keeps that
// from costing an API call (and an anonymous rate-limit slot) per page view.
// A signed-in page always asks: the panel's layout stays mounted while the
// person moves around, so one stale answer right after a logo upload (from
// another replica's copy, say) would stay on the screen until a reload.
const TTL_MS = 10_000;
const shared = new LastKnown<Appearance>('appearance');

/** Makes the next page read the settings again (after they change). */
export function invalidateAppearance() {
    shared.expire();
}

/**
 * Look and regional defaults for this request (read once per request). A
 * failing API must not take the sign-in page down nor replace a company's
 * name and logo with Messora's: errors answer the last known values, and
 * the defaults only without any.
 */
export const getAppearance = cache(async (): Promise<Appearance> => {
    // At the shared app host the signed-in session decides the company
    // (anonymous visitors get Messora's defaults), so a session's copy is
    // kept apart from the host's.
    const token = await getSessionToken();
    const host =
        (requestHost(await headers()) ?? '') +
        (token
            ? '|' + createHash('sha256').update(token).digest('base64url')
            : '');
    const hit = token ? undefined : shared.fresh(host);
    if (hit) return hit;
    try {
        const value = (await api<Appearance>('/appearance')).data;
        shared.set(host, value, TTL_MS);
        return value;
    } catch {
        return shared.known(host) ?? fallbackAppearance;
    }
});
