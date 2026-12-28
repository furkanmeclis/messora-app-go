/*
 * The panel's Content-Security-Policy (proxy.ts sends it with every page).
 * Kept free of path aliases so the unit tests can import it directly.
 */

import { META_IMAGE_HOSTS } from './remote-images.ts';

/** Origins a page needs beyond its own, decided per request in proxy.ts. */
export type CspInput = {
    /** The per-request script nonce. */
    nonce: string;
    /** `next dev`: eval for fast refresh and any ws: for its socket. */
    dev: boolean;
    /** The realtime WebSocket's origin (ws(s)://host), or ''. */
    socket: string;
    /** Other workspaces' logos (the workspace picker), or ''. */
    logos: string;
    /** Meta's Embedded Signup sources (its settings page only), or null. */
    meta: {
        script: string;
        img: string;
        connect: string;
        frame: string;
    } | null;
    /** Cloudflare Turnstile's origin (sign-up, forgot password), or ''. */
    turnstile: string;
    /** PayTR's payment frame origin (billing pages), or ''. */
    paytr: string;
    /** Template previews may show a header image from any https host. */
    remoteImages: boolean;
    /** The card payment's frame-exit page may be framed by the panel. */
    framedBySelf: boolean;
    /**
     * The CDN in front of the public bucket (PUBLIC_ASSET_BASE_URL, origin
     * only), or ''. Public files (logos, shared files, template samples)
     * may be addressed there, so images and media may load from it.
     */
    assetOrigin: string;
};

function list(...sources: (string | false | null | undefined)[]): string {
    return sources.filter(Boolean).join(' ');
}

/** Routes that stream a stored file (people's uploads) to the browser. */
const FILE_ROUTES = ['/bff/library/', '/bff/media/'];

/**
 * The policy of a stored file, opened in its own tab too: it can load and
 * run nothing and is no part of the panel. undefined for every other path.
 */
export function fileCsp(pathname: string): string | undefined {
    return FILE_ROUTES.some((r) => pathname.startsWith(r))
        ? "default-src 'none'; sandbox"
        : undefined;
}

/** The policy for one panel page. */
export function panelCsp(i: CspInput): string {
    return [
        `default-src 'self'`,
        `script-src ${list("'self'", `'nonce-${i.nonce}'`, "'strict-dynamic'", i.meta?.script, i.turnstile, i.dev && "'unsafe-eval'")}`,
        `style-src 'self' 'unsafe-inline'`,
        `img-src ${list("'self'", 'data:', 'blob:', i.remoteImages ? 'https:' : META_IMAGE_HOSTS, i.logos, i.assetOrigin, i.meta?.img)}`,
        // Video and audio: the panel's own routes, object URLs of picked
        // files (measured before upload) and the public-asset CDN.
        `media-src ${list("'self'", 'blob:', i.assetOrigin)}`,
        `font-src 'self'`,
        `connect-src ${list("'self'", i.socket, i.meta?.connect, i.dev && 'ws: wss:')}`,
        // The push-only service worker (public/push-sw.js).
        `worker-src 'self'`,
        `frame-src ${list("'self'", i.meta?.frame, i.paytr, i.turnstile)}`,
        `object-src 'none'`,
        `base-uri 'self'`,
        `form-action 'self'`,
        // Nothing frames the panel, not even its own pages; only the card
        // payment's frame-exit page may be opened in the payment frame.
        i.framedBySelf ? `frame-ancestors 'self'` : `frame-ancestors 'none'`,
    ].join('; ');
}

/**
 * The origin (scheme://host[:port]) of PUBLIC_ASSET_BASE_URL for the
 * policy: '' when unset, null when the value is not a usable URL. https is
 * required unless the panel itself runs on plain http (local installs);
 * a path on the CDN is allowed and dropped (CSP needs the origin only).
 */
export function assetOrigin(
    raw: string | undefined,
    secure: boolean,
): string | null {
    const v = raw?.trim();
    if (!v) return '';
    let u: URL;
    try {
        u = new URL(v);
    } catch {
        return null;
    }
    if (u.protocol !== 'https:' && (u.protocol !== 'http:' || secure)) {
        return null;
    }
    if (u.username || u.password || u.search || u.hash) return null;
    // Only a plain host[:port] may end up in the policy.
    if (!/^[a-z0-9.-]+(?::\d{1,5})?$/.test(u.host)) return null;
    return u.origin;
}
