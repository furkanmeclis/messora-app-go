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
function settingsRoute(page: string | undefined): AppRoute {
    switch (page) {
        case 'team':
            return { href: '/team', native: true };
        case 'phone-numbers':
        case 'meta':
            return { href: '/channels', native: true };
        case 'audit-log':
            return { href: '/audit', native: true };
        case 'api-keys':
        case 'webhooks':
            // For developers: in the web panel only.
            return FALLBACK;
        case 'connected-apps':
            return { href: '/ai-apps', native: true };
        case 'library':
            return { href: '/library/settings', native: true };
        case 'approvals':
            // Requests are decided on the web; the app lists mine under
            // templates.
            return { href: '/templates', native: true };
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

/** The inbox chips a link may open with (src/features/inbox/list-logic.ts). */
export type InboxLinkFilter =
    'unread' | 'mine' | 'unassigned' | 'waitingHuman' | 'closing';

/**
 * The panel's inbox filters (`unread=true`, `ai=waiting_human`,
 * `window=closing`, `assignee=me|unassigned`) as the inbox chip to open with. Anything else: none, plain `/inbox`.
 */
export function inboxFilter(query: URLSearchParams): InboxLinkFilter | null {
    const unread = query.get('unread');
    if (unread === '1' || unread === 'true') return 'unread';
    if (query.get('ai') === 'waiting_human') return 'waitingHuman';
    if (query.get('window') === 'closing') return 'closing';
    const assignee = query.get('assignee');
    if (assignee === 'me') return 'mine';
    if (assignee === 'unassigned') return 'unassigned';
    return null;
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
            const filter = inboxFilter(query);
            return {
                href: filter ? `/inbox?filter=${filter}` : '/inbox',
                native: true,
            };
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
            if (second === 'new')
                return { href: '/campaigns/new', native: true };
            if (second === 'compare') {
                const chosen = query.toString();
                return {
                    href: `/campaigns/compare${chosen ? `?${chosen}` : ''}`,
                    native: true,
                };
            }
            return withId(first, second);
        case 'assistant':
            if (second === 'settings')
                return { href: '/assistant/settings', native: true };
            if (second === 'routines') {
                const run = query.get('run') ?? '';
                return {
                    href: UUID.test(run)
                        ? `/assistant/routines?run=${run.toLowerCase()}`
                        : '/assistant/routines',
                    native: true,
                };
            }
            // The panel names an open chat `chat`.
            return withId(
                first,
                second ?? query.get('thread') ?? query.get('chat') ?? '',
            );
        case 'automations':
        case 'library':
            return withId(first, second);
        case 'templates':
            if (second === 'offers') return withId('offers', segments[2]);
            if (second === 'new')
                return { href: '/templates/new', native: true };
            return withId('templates', second ?? query.get('id') ?? '');
        case 'offers':
            return withId('offers', second);
        case 'tickets':
            return withId('tickets', second);
        case 'support':
            if (second === 'new') return { href: '/support/new', native: true };
            return withId('support', second);
        case 'ai-knowledge': {
            // The questions; the rest of the knowledge base is on the web.
            const tab = query.get('tab');
            if (tab !== 'questions' && tab !== 'answers') return FALLBACK;
            const show = query.get('show');
            return {
                href:
                    show === 'waiting'
                        ? '/questions?show=waiting'
                        : '/questions',
                native: true,
            };
        }
        case 'answer-reviews':
            return {
                href:
                    query.get('view') === 'objections'
                        ? '/answer-reviews?view=objections'
                        : '/answer-reviews',
                native: true,
            };
        case 'ai-profiles':
            if (second === 'suggestions')
                return { href: '/agents/suggestions', native: true };
            return withId('agents', second);
        case 'settings':
            return settingsRoute(second);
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
