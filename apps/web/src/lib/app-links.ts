/**
 * The association files that let links on the shared app host open the
 * mobile app (docs/DEEP_LINKS.md): Android's Digital Asset Links statement
 * and Apple's apple-app-site-association. Both come from the environment;
 * without it there is no file (404), so nothing claims to be verified.
 * Pure, so it can be unit-tested; the route handlers in
 * app/.well-known/ serve the results.
 */
import paths from './app-links.json' with { type: 'json' };

export type AppLinkPaths = {
    exact: string[];
    prefixes: string[];
    tokens: string[];
};

export const APP_LINK_PATHS: AppLinkPaths = {
    exact: paths.exact,
    prefixes: paths.prefixes,
    tokens: paths.tokens,
};

type Env = Record<string, string | undefined>;

const PACKAGE = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;
const FINGERPRINT = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;
// <10-character team ID>.<bundle ID>
const APP_ID = /^[A-Z0-9]{10}\.[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+$/;

function list(raw: string | undefined): string[] {
    return (raw ?? '')
        .split(/[\s,]+/)
        .map((v) => v.trim())
        .filter(Boolean);
}

/**
 * SHA-256 certificate fingerprints in Google's form (upper-case hex pairs
 * joined by colons). Accepts lower case and plain hex; drops anything that
 * is not 32 bytes.
 */
export function fingerprints(raw: string | undefined): string[] {
    const out: string[] = [];
    for (const v of list(raw)) {
        const hex = v.replace(/:/g, '').toUpperCase();
        const fp = hex.match(/.{1,2}/g)?.join(':') ?? '';
        if (FINGERPRINT.test(fp) && !out.includes(fp)) out.push(fp);
    }
    return out;
}

/** /.well-known/assetlinks.json, or null when it is not configured. */
export function assetLinks(env: Env) {
    const pkg = env.MOBILE_ANDROID_PACKAGE?.trim() || 'tech.messora.app';
    const certs = fingerprints(env.MOBILE_ANDROID_CERT_SHA256);
    if (!PACKAGE.test(pkg) || certs.length === 0) return null;
    return [
        {
            relation: ['delegate_permission/common.handle_all_urls'],
            target: {
                namespace: 'android_app',
                package_name: pkg,
                sha256_cert_fingerprints: certs,
            },
        },
    ];
}

/** The App IDs (TEAMID.bundle) of MOBILE_APPLE_APP_IDS that are valid. */
export function appleAppIds(raw: string | undefined): string[] {
    return [...new Set(list(raw).filter((v) => APP_ID.test(v)))];
}

type Component = {
    '/': string;
    '?'?: Record<string, string>;
    exclude?: boolean;
    comment?: string;
};

/** The URL components of the AASA file, from the allow-list. */
export function aasaComponents(p: AppLinkPaths = APP_LINK_PATHS): Component[] {
    const out: Component[] = [];
    for (const path of p.exact) out.push({ '/': path });
    for (const prefix of p.prefixes) {
        out.push({ '/': prefix }, { '/': `${prefix}/*` });
    }
    // The token pages only with their token (the bare page stays web).
    for (const path of p.tokens) {
        out.push({ '/': path, '?': { token: '?*' } });
    }
    return out;
}

/** /.well-known/apple-app-site-association, or null when not configured. */
export function appleAppSiteAssociation(env: Env) {
    const appIDs = appleAppIds(env.MOBILE_APPLE_APP_IDS);
    if (appIDs.length === 0) return null;
    return {
        applinks: {
            details: [{ appIDs, components: aasaComponents() }],
        },
    };
}

/**
 * Whether the app handles path (pathname and query, as in a link), the
 * same rules as the AASA components and the app's intent filters.
 */
export function opensApp(path: string, p: AppLinkPaths = APP_LINK_PATHS) {
    let u: URL;
    try {
        u = new URL(path, 'https://x');
    } catch {
        return false;
    }
    const name = u.pathname;
    if (p.exact.includes(name)) return true;
    if (p.prefixes.some((x) => name === x || name.startsWith(x + '/')))
        return true;
    return p.tokens.includes(name) && Boolean(u.searchParams.get('token'));
}

/** The response for one of the association files. */
export function associationResponse(body: unknown): Response {
    if (body === null) {
        return new Response('Not found', {
            status: 404,
            headers: { 'Cache-Control': 'no-store' },
        });
    }
    return new Response(JSON.stringify(body), {
        status: 200,
        headers: {
            'Content-Type': 'application/json',
            // Apple's CDN and Google's verifier fetch these; an hour keeps
            // a changed key from waiting long behind a proxy cache.
            'Cache-Control': 'public, max-age=3600',
        },
    });
}
