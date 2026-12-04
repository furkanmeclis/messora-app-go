import { isLocale, type Locale } from '../i18n/config.ts';

/**
 * Query parameter of links from the website (and mails) that names the
 * language the visitor was reading. The proxy turns it into the language
 * cookie and drops it from the address, so that a language picked later on
 * the sign-in screens is not undone by a reload.
 */
export const LANG_PARAM = 'lang';

/**
 * The language a link asks for and the query string without it, or null
 * when the address has no such parameter. An unknown language is dropped
 * too (locale null).
 */
export function linkLocale(
    params: URLSearchParams,
): { locale: Locale | null; search: string } | null {
    if (!params.has(LANG_PARAM)) return null;
    const asked = params.get(LANG_PARAM)?.toLowerCase();
    const rest = new URLSearchParams(params);
    rest.delete(LANG_PARAM);
    const q = rest.toString();
    return { locale: isLocale(asked) ? asked : null, search: q && `?${q}` };
}
