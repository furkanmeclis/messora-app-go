import { NextResponse, type NextRequest } from 'next/server';

/**
 * A per-request CSP nonce: scripts run only with it, and the page loads
 * nothing from other origins (fonts, highlighting and search are bundled;
 * the system health popover reads /api/v1/status on this origin).
 */
export function proxy(req: NextRequest) {
    const nonce = btoa(crypto.randomUUID());
    const dev = process.env.NODE_ENV === 'development';
    const csp = [
        `default-src 'self'`,
        `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
        `style-src 'self' 'unsafe-inline'`,
        `img-src 'self' data: blob:`,
        `font-src 'self'`,
        `connect-src 'self'${dev ? ' ws: wss:' : ''}`,
        `object-src 'none'`,
        `base-uri 'self'`,
        `form-action 'self'`,
        `frame-ancestors 'none'`,
    ].join('; ');
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set('x-nonce', nonce);
    requestHeaders.set('Content-Security-Policy', csp);
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    res.headers.set('Content-Security-Policy', csp);
    return res;
}

// Paths are below the base path (/docs): the references' pages, not their
// assets or search routes (/api/api/…, /partner/api/…).
export const config = {
    matcher: [
        '/((?!_next/static|_next/image|icon.svg|og.png|api/api/|partner/api/).*)',
    ],
};
