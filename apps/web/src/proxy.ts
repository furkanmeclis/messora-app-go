import { NextResponse, type NextRequest } from 'next/server';
import { requestHost } from '@/lib/host';
import {
    configuredBaseDomain,
    isAdminHost,
    PLATFORM_SEGMENT,
    workspaceImageSource,
} from '@/lib/platform-host';
import { isSignupPage, SDK_CSP } from '@/lib/embedded-signup';
import { isTurnstilePage, TURNSTILE_ORIGIN } from '@/lib/turnstile';
import { allowsRemoteImages } from '@/lib/remote-images';
import { LOCALE_COOKIE } from '@/i18n/config';
import { linkLocale } from '@/lib/link-locale';
import { legacySettingsRedirect } from '@/lib/settings-nav';
import { adminRedirect } from '@/app/platform-admin/redirects';
import {
    isBillingPage,
    isPaymentReturnPage,
    paytrFrameOrigin,
} from '@/lib/paytr';
import { hostStatus } from '@/lib/server/host-status';
import { appArgument, smartBannerContent } from '@/lib/mobile-app';
import { serverConfig } from '@/lib/server/config-core';
import { fileCsp, panelCsp } from '@/lib/csp';
import { preferredLang, unknownWorkspacePage } from '@/lib/unknown-workspace';
import { WORKSPACE_PARAM, workspaceId } from '@/lib/workspace-link';

/** Where the browser reports unhandled errors (components/error-reporter). */
const CLIENT_ERRORS = '/bff/client-errors';

/** Routes of a workspace reachable without a session. */
const PUBLIC = [
    '/login',
    '/invite',
    '/forgot-password',
    '/reset-password',
    '/signup',
    '/verify-email',
    '/confirm-email',
    '/auth/handoff',
    // Sign-in with GitHub, Google and Apple (start, callback, TOTP
    // hand-over). Apple's callback is a cross-site form post: the page that
    // posts is Apple's, so form-action below stays 'self'.
    '/auth/oauth',
    '/logout',
    '/api/health',
    // The organisation logo appears on the sign-in page.
    '/bff/logo',
    '/bff/favicon',
    // PayTR's return page inside its payment frame (it only takes the
    // window to the signed-in result page).
    '/payment/return',
    // Unhandled browser errors, also from the sign-in pages.
    CLIENT_ERRORS,
];
const SESSION_COOKIES = ['__Host-messora_session', 'messora_session'];

/** Opens the workspace a link names (app/auth/switch/route.ts). */
const SWITCH_ROUTE = '/auth/switch';

/** Routes of the platform admin panel reachable without a session. */
const PLATFORM_PUBLIC = ['/login', '/bootstrap', '/logout'];
const PLATFORM_COOKIES = ['__Host-messora_platform', 'messora_platform'];

function matches(pathname: string, list: string[]) {
    return list.some((p) => pathname === p || pathname.startsWith(p + '/'));
}

/** The content of the page's apple-itunes-app meta tag (root layout). */
const APP_BANNER_HEADER = 'x-app-banner';

/**
 * Edge proxy: a per-request CSP nonce (scripts run only with it), a cheap
 * signed-in check that redirects anonymous visitors to the sign-in page,
 * and the admin host. The platform admin panel (`admin.<base>`) is served
 * from an internal route segment that no other host can reach, and the
 * admin host serves nothing else. Authorization itself is always decided
 * by the Go API.
 */
export async function proxy(req: NextRequest) {
    const { pathname, search } = req.nextUrl;
    // The browser's host (see requestHost: X-Forwarded-Host first).
    const host = requestHost(req.headers) ?? req.nextUrl.host;
    const base = configuredBaseDomain();
    const admin = isAdminHost(host, base);

    // The internal segment exists only behind the admin host's rewrite.
    if (
        pathname === PLATFORM_SEGMENT ||
        pathname.startsWith(PLATFORM_SEGMENT + '/')
    ) {
        return new NextResponse('Not found', { status: 404 });
    }

    // Served as they are on every host (no platform version needed).
    const shared =
        pathname === '/api/health' ||
        pathname === '/bff/favicon' ||
        pathname === CLIENT_ERRORS;

    // A workspace address whose plan has no own addresses (only Kurumsal
    // has them) sends the browser to the same page at the shared app host.
    if (!admin && pathname !== '/api/health' && pathname !== CLIENT_ERRORS) {
        const status = await hostStatus(host, base);
        if (status.shared) {
            const res = NextResponse.redirect(
                status.shared + pathname + search,
                308,
            );
            res.headers.set('Cache-Control', 'no-store');
            return res;
        }
        // No workspace has this address (a made-up sub-domain): a plain
        // 404 pointing to the shared app host, never a sign-in form under
        // a name that belongs to nobody.
        if (status.unknown) {
            const proto =
                req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ||
                req.nextUrl.protocol.replace(/:$/, '');
            const page = unknownWorkspacePage(
                preferredLang(req.headers.get('accept-language')),
                `${proto === 'http' ? 'http' : 'https'}://app.${base}${/:\d+$/.exec(host)?.[0] ?? ''}/login`,
            );
            return new NextResponse(page, {
                status: 404,
                headers: {
                    'Content-Type': 'text/html; charset=utf-8',
                    'Cache-Control': 'no-store',
                    'X-Robots-Tag': 'noindex',
                    'Content-Security-Policy':
                        "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
                },
            });
        }
    }
    // A link from the website names the language it was read in: the
    // sign-in screens (and a new account) continue in it.
    const asked =
        admin || (req.method !== 'GET' && req.method !== 'HEAD')
            ? null
            : linkLocale(req.nextUrl.searchParams);
    if (asked) {
        const url = req.nextUrl.clone();
        url.search = asked.search;
        const res = NextResponse.redirect(url);
        res.headers.set('Cache-Control', 'no-store');
        if (asked.locale) {
            res.cookies.set(LOCALE_COOKIE, asked.locale, {
                sameSite: 'lax',
                path: '/',
                secure: req.headers
                    .get('x-forwarded-proto')
                    ?.startsWith('https'),
                maxAge: 60 * 60 * 24 * 365,
            });
        }
        return res;
    }
    // Pages that moved under /settings keep their old
    // addresses as permanent redirects. Only workspace hosts: the admin
    // panel has its own /users and /audit.
    const moved = admin ? null : legacySettingsRedirect(pathname);
    if (moved) {
        const url = req.nextUrl.clone();
        const [path, hash] = moved.split('#');
        url.pathname = path!;
        url.hash = hash ?? '';
        return NextResponse.redirect(url, 308);
    }
    // Old addresses of the admin panel (moved pages, settings that moved
    // under /settings). The cloned URL keeps the query.
    const adminMoved = admin && !shared ? adminRedirect(pathname) : null;
    if (adminMoved) {
        const url = req.nextUrl.clone();
        url.pathname = adminMoved;
        return NextResponse.redirect(url, 308);
    }
    const isPublic = admin
        ? shared || matches(pathname, PLATFORM_PUBLIC)
        : matches(pathname, PUBLIC);
    const signedIn = (admin ? PLATFORM_COOKIES : SESSION_COOKIES).some((c) =>
        req.cookies.has(c),
    );
    // A link into the shared app host names its workspace: a signed-in
    // visitor of another workspace is moved there first (if a member).
    const linked = workspaceId(req.nextUrl.searchParams.get(WORKSPACE_PARAM));
    if (
        !admin &&
        signedIn &&
        linked &&
        !isPublic &&
        pathname !== SWITCH_ROUTE
    ) {
        const url = req.nextUrl.clone();
        url.pathname = SWITCH_ROUTE;
        url.search = `?to=${linked}&next=${encodeURIComponent(pathname + search)}`;
        return NextResponse.redirect(url, 303);
    }
    if (!isPublic && !signedIn) {
        const url = req.nextUrl.clone();
        url.pathname = '/login';
        url.search =
            pathname === '/'
                ? ''
                : `?next=${encodeURIComponent(pathname + search)}`;
        return NextResponse.redirect(url);
    }

    const nonce = btoa(crypto.randomUUID());
    const dev = process.env.NODE_ENV === 'development';
    // The realtime WebSocket (Centrifugo behind Caddy's /connection route)
    // lives on this origin; older browsers do not let 'self' cover ws(s):.
    const proto =
        req.headers.get('x-forwarded-proto')?.split(',')[0] ??
        req.nextUrl.protocol;
    const https = proto.trim().replace(/:$/, '') === 'https';
    // Only a plain host[:port] may end up in the policy.
    const plainHost = /^[a-z0-9.\-:[\]]+$/i.test(host);
    const socket = plainHost ? `${https ? 'wss' : 'ws'}://${host}` : '';
    // Other workspaces' logos (the workspace picker).
    const logos = plainHost ? workspaceImageSource(host, https, base) : '';
    // Meta's JavaScript SDK (Embedded Signup) runs only on its settings
    // page: its script, frames and calls are allowed there and nowhere else.
    const meta = isSignupPage(pathname);
    // PayTR's payment page is framed only on the billing pages; its return
    // page (/payment/return) may be loaded inside that frame.
    const paytr = isBillingPage(pathname)
        ? paytrFrameOrigin(process.env.PAYTR_FRAME_ORIGIN)
        : '';
    const framedBySelf = isPaymentReturnPage(pathname);
    // Cloudflare Turnstile's script and challenge frame, only on the pages
    // that show the widget (sign-up, forgot password).
    const turnstile = isTurnstilePage(pathname) ? TURNSTILE_ORIGIN : '';
    // Template previews may show a header image from any https host.
    const remoteImages = allowsRemoteImages(pathname);
    const csp = panelCsp({
        nonce,
        dev,
        socket,
        logos,
        meta: meta ? SDK_CSP : null,
        turnstile,
        paytr,
        remoteImages,
        framedBySelf,
        // Public files may be addressed on the CDN (PUBLIC_ASSET_BASE_URL).
        assetOrigin: serverConfig().publicAssetOrigin,
    });

    const requestHeaders = new Headers(req.headers);
    requestHeaders.set('x-nonce', nonce);
    requestHeaders.set('x-pathname', pathname);
    // Safari's Smart App Banner on workspace hosts, opening the same page in
    // the app where the app handles it (the admin host has no app).
    if (admin || !plainHost) requestHeaders.delete(APP_BANNER_HEADER);
    else
        requestHeaders.set(
            APP_BANNER_HEADER,
            smartBannerContent(
                appArgument(
                    `${https ? 'https' : 'http'}://${host}`,
                    pathname + search,
                ),
            ),
        );
    requestHeaders.set('Content-Security-Policy', csp);
    let res: NextResponse;
    if (admin && !shared) {
        const url = req.nextUrl.clone();
        url.pathname = PLATFORM_SEGMENT + (pathname === '/' ? '' : pathname);
        res = NextResponse.rewrite(url, {
            request: { headers: requestHeaders },
        });
    } else {
        res = NextResponse.next({ request: { headers: requestHeaders } });
    }
    // This header wins over a route's own.
    res.headers.set('Content-Security-Policy', fileCsp(pathname) ?? csp);
    return res;
}

export const config = {
    matcher: [
        // Everything except static assets and the upload routes, which
        // stream files of up to 100 MB (a proxy would buffer the body and
        // cut it at 10 MB); they check the session themselves. The AI
        // clients' logos (public/mcp-clients) are served on every host, the
        // admin host too (its rewrite would otherwise miss them). The
        // mobile app's association files are served on every host as they
        // are: no sign-in redirect, no workspace host rules, never a
        // redirect (Apple and Google refuse one; docs/DEEP_LINKS.md).
        '/((?!_next/static|_next/image|favicon.ico|robots.txt|bff/contact-imports|bff/media-upload|bff/library-upload|bff/knowledge-upload|bff/template-sample|bff/support-upload|bff/assistant-upload|mcp-clients/|sw\\.js|push-sw\\.js|\\.well-known/assetlinks\\.json|\\.well-known/apple-app-site-association).*)',
    ],
};
