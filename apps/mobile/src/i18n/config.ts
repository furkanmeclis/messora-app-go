// Same locales and helpers as the panel (apps/web/src/i18n/config.ts).
export const locales = ['en', 'tr', 'de', 'fr', 'it', 'es'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'en';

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
 * Content the workspace or the platform writes itself (preset names, AI
 * answers) exists in Turkish and English: the other languages get English.
 */
export function contentLocale(l: Locale): 'tr' | 'en' {
    return l === 'tr' ? 'tr' : 'en';
}

/** First supported language among the device's preferred languages. */
export function deviceLocale(
    preferred: readonly { languageCode?: string | null }[],
): Locale {
    for (const l of preferred) {
        const code = l.languageCode?.toLowerCase();
        if (isLocale(code)) return code;
    }
    return defaultLocale;
}

/** Flags beside the languages in pickers ("system": the phone's choice). */
export const localeFlags: Record<Locale | 'system', string> = {
    system: '🌐',
    en: '🇬🇧',
    tr: '🇹🇷',
    de: '🇩🇪',
    fr: '🇫🇷',
    it: '🇮🇹',
    es: '🇪🇸',
};
