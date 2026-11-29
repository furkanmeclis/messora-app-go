/**
 * Maps the panel's paths (what notifications and push messages carry,
 * e.g. "/inbox?status=all&c=<id>") onto the app's routes. Pure, so it can
 * be unit-tested. Anything the app has no screen for opens the
 * notification center; the person can continue in the web panel there.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AppRoute = {
    /** The expo-router href. */
    href: string;
    /** True when the app has its own screen for the path. */
    native: boolean;
};

const FALLBACK: AppRoute = { href: '/notifications', native: false };

function splitPath(path: string): {
    segments: string[];
    query: URLSearchParams;
} {
    const [p = '', q = ''] = path.split('?', 2);
    return {
        segments: p.split('/').filter(Boolean),
        query: new URLSearchParams(q.split('#', 1)[0] ?? ''),
    };
}

export function routeForPath(path: string | null | undefined): AppRoute {
    // Only paths of the workspace (never absolute or protocol-relative URLs).
    if (!path || !/^\/(?!\/)/.test(path)) return FALLBACK;
    const { segments, query } = splitPath(path);
    const [first, second] = segments;
    switch (first) {
        case 'inbox': {
            const id = second ?? query.get('c') ?? '';
            if (UUID.test(id))
                return { href: `/inbox/${id.toLowerCase()}`, native: true };
            return { href: '/inbox', native: true };
        }
        case 'contacts': {
            if (second && UUID.test(second))
                return {
                    href: `/contacts/${second.toLowerCase()}`,
                    native: true,
                };
            return { href: '/contacts', native: true };
        }
        case 'notifications':
            return { href: '/notifications', native: true };
        case 'search':
            return { href: '/search', native: true };
        case 'account':
            if (second === 'notifications')
                return { href: '/notifications/preferences', native: true };
            return { href: '/settings', native: true };
        default:
            return FALLBACK;
    }
}

/** What a push message carries (internal/modules/notify/mobilepush.go). */
export type PushData = {
    notification_id?: string;
    kind?: string;
    category?: string;
    tenant_id?: string;
    path?: string;
    url?: string;
};

export function parsePushData(raw: unknown): PushData | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    const str = (k: string) =>
        typeof r[k] === 'string' ? (r[k] as string) : undefined;
    const out: PushData = {
        notification_id: str('notification_id'),
        kind: str('kind'),
        category: str('category'),
        tenant_id: str('tenant_id'),
        path: str('path'),
        url: str('url'),
    };
    return out.path || out.notification_id ? out : null;
}
