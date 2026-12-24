/**
 * Old addresses of the platform admin panel and where they live now. The
 * proxy (src/proxy.ts) answers them on the admin host with a permanent
 * redirect that keeps the query. Exact paths only: `/paytr/callbacks` is
 * a page of its own, `/paytr` is not. No `@/` imports: the proxy and the
 * Node tests load this file.
 */
export const ADMIN_REDIRECTS: Record<string, string> = {
    '/billing-settings': '/settings/billing',
    '/email': '/settings/notifications',
    '/alerts': '/settings/alerts',
    '/paytr': '/settings/paytr',
    '/tech-provider': '/settings/tech-provider',
    '/sign-in': '/settings/sign-in',
    '/ai-keys': '/settings/ai',
    '/support': '/support-access',
    '/exchange-rate': '/settings/exchange-rate',
    '/settings/email': '/settings/notifications',
    '/settings/web-push': '/settings/notifications',
    '/settings/mobile-push': '/settings/notifications',
    '/settings/legal': '/settings/branding',
    // The feature switches are gone: every finished feature is on.
    '/settings/flags': '/settings',
};

/** The new address of an old admin path, or null. */
export function adminRedirect(pathname: string): string | null {
    return Object.hasOwn(ADMIN_REDIRECTS, pathname)
        ? ADMIN_REDIRECTS[pathname]!
        : null;
}
