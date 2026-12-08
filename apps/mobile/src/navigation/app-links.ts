/**
 * Links that open the app (docs/DEEP_LINKS.md): universal links and App
 * Links on the shared app host, and the app's own `messora://` scheme.
 * Pure, so it can be unit-tested. The `/open` screen acts on the result.
 */
import paths from './app-links.json';
import { routeForPath } from './deep-links';

/**
 * The hosts in the app's entitlements and intent filters (app.config.ts).
 * Compiled into the binary, so the list is a constant.
 */
export const APP_LINK_HOSTS = ['app.messora.tech'] as const;

/** The app's own URL scheme (app.config.ts `scheme`). */
export const APP_SCHEME = 'messora';

/** The query parameter that names a link's workspace on the shared host. */
export const WORKSPACE_PARAM = 'workspace';

export const APP_LINK_PATHS = {
    exact: paths.exact,
    prefixes: paths.prefixes,
    tokens: paths.tokens,
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A URL split into its parts. Regular expressions rather than URL, whose
 * getters React Native does not implement everywhere.
 */
export function splitUrl(raw: string): {
    scheme: string;
    host: string;
    path: string;
    query: string;
} | null {
    const m =
        /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)([^?#]*)(?:\?([^#]*))?(?:#.*)?$/i.exec(
            raw.trim(),
        );
    if (!m) return null;
    return {
        scheme: m[1]!.toLowerCase(),
        host: m[2]!.toLowerCase(),
        path: m[3] || '/',
        query: m[4] ?? '',
    };
}

/** A workspace (tenant) ID from a link or a route parameter, else undefined. */
export function linkedWorkspace(
    raw: string | null | undefined,
): string | undefined {
    const v = raw?.trim();
    return v && UUID.test(v) ? v.toLowerCase() : undefined;
}

function param(query: string, name: string): string | undefined {
    try {
        return new URLSearchParams(query).get(name) ?? undefined;
    } catch {
        return undefined;
    }
}

/** Whether the app handles path: the same rules as the AASA and the intent filters. */
export function opensApp(path: string, query = ''): boolean {
    if (APP_LINK_PATHS.exact.includes(path)) return true;
    if (
        APP_LINK_PATHS.prefixes.some(
            (p) => path === p || path.startsWith(p + '/'),
        )
    )
        return true;
    return isTokenPath(path) && Boolean(param(query, 'token'));
}

export function isTokenPath(path: string): boolean {
    return APP_LINK_PATHS.tokens.includes(path);
}

export type AppLink =
    /** A screen of the app. */
    | {
          kind: 'app';
          host: string;
          origin: string;
          /** The panel path with its query, for routeForPath. */
          path: string;
          workspace?: string;
      }
    /** A one-time token page of the panel (verify, reset, invitation). */
    | {
          kind: 'token';
          host: string;
          origin: string;
          url: string;
          workspace?: string;
      }
    /** Anything else: the browser opens it. */
    | { kind: 'browser'; url: string };

const isAppHost = (host: string) =>
    (APP_LINK_HOSTS as readonly string[]).includes(host);

/**
 * What an incoming URL is. `messora://inbox?c=…` is read as the path
 * `/inbox?c=…` on the shared host. Returns null for what is not a link
 * (Expo's development URLs, an empty string).
 */
export function parseAppLink(raw: string | null | undefined): AppLink | null {
    if (!raw) return null;
    const u = splitUrl(raw);
    if (!u) return null;
    let host = u.host;
    let path = u.path;
    if (u.scheme === APP_SCHEME) {
        // messora://inbox/<id> has "inbox" as its host.
        path = ('/' + [u.host, u.path].join('/')).replace(/\/{2,}/g, '/');
        if (path.length > 1) path = path.replace(/\/$/, '');
        host = APP_LINK_HOSTS[0];
    } else if (u.scheme !== 'https') {
        return null;
    }
    const origin = `https://${host}`;
    const url = `${origin}${path}${u.query ? `?${u.query}` : ''}`;
    if (!isAppHost(host) || !opensApp(path, u.query))
        return { kind: 'browser', url };
    const workspace = linkedWorkspace(param(u.query, WORKSPACE_PARAM));
    if (isTokenPath(path))
        return { kind: 'token', host, origin, url, workspace };
    return {
        kind: 'app',
        host,
        origin,
        path: path + (u.query ? `?${u.query}` : ''),
        workspace,
    };
}

/**
 * Expo Router's `redirectSystemPath` (src/app/+native-intent.tsx): every
 * link that opens the app goes to the `/open` screen, which picks the
 * workspace and the screen. Everything else is left alone.
 */
export function nativeIntentPath(path: string): string {
    const u = splitUrl(path);
    if (!u) return path;
    if (u.scheme !== APP_SCHEME && !(u.scheme === 'https' && isAppHost(u.host)))
        return path;
    // A link the app wrote itself (messora://open?url=…).
    if (u.scheme === APP_SCHEME && u.host === 'open') return path;
    // A bare `messora://` (or `messora:///`) is how the system starts the
    // app with no link at all, e.g. from TestFlight: the app's own start
    // (the inbox), not a link to the overview.
    if (u.scheme === APP_SCHEME && u.host === '' && u.path === '/' && !u.query)
        return '/';
    return `/open?url=${encodeURIComponent(path)}`;
}

/** The part of a workspace the resolver needs. */
export type LinkWorkspace = {
    id: string;
    host: string;
    origin: string;
    tenantId?: string;
    signedIn: boolean;
};

export type LinkAction =
    | { action: 'navigate'; workspaceId: string; href: string }
    | {
          action: 'token';
          url: string;
          origin: string;
          /** The signed-in workspace of the link, if any. */
          workspaceId?: string;
          workspace?: string;
      }
    | { action: 'sign-in'; origin: string; workspace?: string }
    | {
          action: 'wrong-workspace';
          origin: string;
          url: string;
          workspace?: string;
      }
    | { action: 'browser'; url: string };

/**
 * What to do with a link, given the workspaces of this device.
 * `afterSignIn` is true when the link was kept through a sign-in: a link
 * that still names no signed-in workspace then belongs to another one.
 */
export function resolveLink(
    link: AppLink,
    workspaces: readonly LinkWorkspace[],
    activeId: string | null,
    afterSignIn = false,
): LinkAction {
    if (link.kind === 'browser') return { action: 'browser', url: link.url };
    const signedIn = workspaces.filter((w) => w.signedIn);
    const active = signedIn.find((w) => w.id === activeId);
    let target: LinkWorkspace | undefined;
    if (link.workspace) {
        target = signedIn.find((w) => w.tenantId === link.workspace);
    } else {
        target =
            (active && active.host === link.host ? active : undefined) ??
            signedIn.find((w) => w.host === link.host) ??
            active;
    }
    if (link.kind === 'token')
        return {
            action: 'token',
            url: link.url,
            origin: link.origin,
            workspaceId: target?.id,
            workspace: link.workspace,
        };
    if (target)
        return {
            action: 'navigate',
            workspaceId: target.id,
            href: routeForPath(link.path).href,
        };
    if (afterSignIn && signedIn.length > 0)
        return {
            action: 'wrong-workspace',
            origin: link.origin,
            url: `${link.origin}${link.path}`,
            workspace: link.workspace,
        };
    return {
        action: 'sign-in',
        origin: link.origin,
        workspace: link.workspace,
    };
}
