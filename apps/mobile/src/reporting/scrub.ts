/**
 * What an error report may carry (docs/MOBILE-101.md, "Privacy"): route
 * patterns, never ids or queries, and text without personal data. The
 * server scrubs everything again; this is the app's own share. Pure.
 */

const UUID_ALL =
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const UUID_ONE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "/inbox/0b5c…?x=1" → "/inbox/:id"; group segments "(app)" are dropped. */
export function routePattern(path: string): string {
    const clean = (path.split(/[?#]/, 1)[0] ?? '')
        .split('/')
        .filter((p) => p && !/^\(.*\)$/.test(p))
        .map((p) =>
            UUID_ONE.test(p) ||
            /^\d{3,}$/.test(p) ||
            /^[A-Za-z0-9_-]{20,}$/.test(p)
                ? ':id'
                : p,
        )
        .join('/');
    return `/${clean}`.slice(0, 100);
}

/** Removes e-mail addresses, phone numbers, tokens and long ids from text. */
export function scrubText(text: string, max: number): string {
    return text
        .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '<email>')
        .replace(/\b(Bearer|bearer)\s+[\w.~+/-]+=*/g, '$1 <token>')
        .replace(
            /\b(msa|msr|msm|msi|ExponentPushToken)[_[][\w\]-]+/g,
            '<token>',
        )
        .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '<jwt>')
        .replace(UUID_ALL, '<id>')
        .replace(/\+?\d[\d\s().-]{7,}\d/g, '<number>')
        .replace(/\?[^\s)'"]+/g, '?<query>')
        .slice(0, max);
}
