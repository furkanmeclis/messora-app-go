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

/** A module's list, or one of its items when the id is a UUID. */
function withId(module: string, id: string | undefined): AppRoute {
    if (id && UUID.test(id))
        return { href: `/${module}/${id.toLowerCase()}`, native: true };
    return { href: `/${module}`, native: true };
}

/** The panel's settings pages that have a module in the app. */
function settingsRoute(page: string | undefined, id?: string): AppRoute {
    switch (page) {
        case 'team':
            return { href: '/team', native: true };
        case 'phone-numbers':
            return { href: '/channels', native: true };
        case 'audit-log':
            return { href: '/audit', native: true };
        case 'api-keys':
            return { href: '/developer/api-keys', native: true };
        case 'webhooks':
            return id && UUID.test(id)
                ? {
                      href: `/developer/webhooks/${id.toLowerCase()}`,
                      native: true,
                  }
                : { href: '/developer/webhooks', native: true };
        case 'connected-apps':
            return { href: '/developer/mcp', native: true };
        case 'library':
            return { href: '/library/settings', native: true };
        case 'security':
            return { href: '/settings/security', native: true };
        case 'billing':
        case 'plan':
            // Billing never opens in the app.
            return FALLBACK;
        default:
            return { href: '/settings', native: true };
    }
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
            if (second === 'security')
                return { href: '/settings/security', native: true };
            return { href: '/settings', native: true };
        case undefined:
            return { href: '/overview', native: true };
        case 'campaigns':
        case 'automations':
        case 'library':
        case 'assistant':
            return withId(first, second ?? query.get('thread') ?? '');
        case 'templates':
            if (second === 'offers') return withId('offers', segments[2]);
            if (second === 'new')
                return { href: '/templates/new', native: true };
            return withId('templates', second ?? query.get('id') ?? '');
        case 'offers':
            return withId('offers', second);
        case 'support':
            if (second === 'new') return { href: '/support/new', native: true };
            return withId('support', second);
        case 'ai-profiles':
            return withId('agents', second);
        case 'settings':
            return settingsRoute(second, segments[2]);
        default:
            return FALLBACK;
    }
}

/** What a push message carries (apps/backend/internal/modules/notify/mobilepush.go). */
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
