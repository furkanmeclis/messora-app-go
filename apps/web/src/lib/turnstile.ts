/**
 * Cloudflare Turnstile on the sign-up and password-reset pages.
 *
 * The widget loads its script from, and renders its challenge in an iframe
 * served by, Cloudflare. The panel's Content-Security-Policy (proxy.ts) allows
 * that origin only on the pages that show the widget, the same way Meta's SDK
 * and PayTR's frame are allowed only where they are used.
 */

/** The origin of Turnstile's script and challenge frame. */
export const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';

const PAGES = new Set(['/signup', '/forgot-password']);

/** Whether pathname shows the Turnstile widget. */
export function isTurnstilePage(pathname: string): boolean {
    return PAGES.has(pathname.replace(/\/+$/, '') || '/');
}
