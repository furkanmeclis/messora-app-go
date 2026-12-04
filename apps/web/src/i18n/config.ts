export const locales = ['en', 'tr', 'de', 'fr', 'it', 'es'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'en';

/** Language picked before anyone is signed in (sign-in screens, website). */
export const LOCALE_COOKIE = 'messora_locale';

export function isLocale(v: unknown): v is Locale {
    return typeof v === 'string' && (locales as readonly string[]).includes(v);
}

const INTL: Record<Locale, string> = {
    en: 'en-GB',
    tr: 'tr-TR',
    de: 'de-DE',
    fr: 'fr-FR',
    it: 'it-IT',
    es: 'es-ES',
};

/** BCP 47 tag for Intl formatting. */
export function intlLocale(l: Locale): string {
    return INTL[l] ?? INTL.en;
}

/** Names shown in language pickers, each in its own language. */
export const localeNames: Record<Locale, string> = {
    en: 'English',
    tr: 'Türkçe',
    de: 'Deutsch',
    fr: 'Français',
    it: 'Italiano',
    es: 'Español',
};

/**
 * Content the workspace or the platform writes itself (plan names, consent
 * messages, AI and support texts) exists in Turkish and English: the other
 * languages read the English one.
 */
export function contentLocale(l: Locale): 'tr' | 'en' {
    return l === 'tr' ? 'tr' : 'en';
}

/** First supported language in an Accept-Language header, or null. */
export function acceptedLocale(
    header: string | null | undefined,
): Locale | null {
    for (const part of (header ?? '').split(',')) {
        const code = part.trim().slice(0, 2).toLowerCase();
        if (isLocale(code)) return code;
    }
    return null;
}
