import { fold } from '@/i18n/text';

/**
 * Meta's template languages, each by its own name: a code such as `pt_BR`
 * says little, and the app's engine cannot name languages. The first ones
 * are the app's languages.
 */
export const TEMPLATE_LANGUAGE_NAMES: Record<string, string> = {
    tr: 'Türkçe',
    en: 'English',
    en_US: 'English (US)',
    en_GB: 'English (UK)',
    de: 'Deutsch',
    fr: 'Français',
    it: 'Italiano',
    es: 'Español',
    es_ES: 'Español (España)',
    es_MX: 'Español (México)',
    es_AR: 'Español (Argentina)',
    pt_BR: 'Português (Brasil)',
    pt_PT: 'Português (Portugal)',
    nl: 'Nederlands',
    ar: 'العربية',
    ru: 'Русский',
    az: 'Azərbaycanca',
    bg: 'Български',
    ca: 'Català',
    cs: 'Čeština',
    da: 'Dansk',
    el: 'Ελληνικά',
    et: 'Eesti',
    fa: 'فارسی',
    fi: 'Suomi',
    he: 'עברית',
    hi: 'हिन्दी',
    hr: 'Hrvatski',
    hu: 'Magyar',
    id: 'Bahasa Indonesia',
    ja: '日本語',
    ka: 'ქართული',
    kk: 'Қазақша',
    ko: '한국어',
    lt: 'Lietuvių',
    lv: 'Latviešu',
    mk: 'Македонски',
    ms: 'Bahasa Melayu',
    nb: 'Norsk bokmål',
    pl: 'Polski',
    ro: 'Română',
    sk: 'Slovenčina',
    sl: 'Slovenščina',
    sq: 'Shqip',
    sr: 'Српски',
    sv: 'Svenska',
    th: 'ไทย',
    uk: 'Українська',
    ur: 'اردو',
    uz: 'Oʻzbekcha',
    vi: 'Tiếng Việt',
    zh_CN: '中文（简体）',
    zh_HK: '中文（香港）',
    zh_TW: '中文（繁體）',
};

/** "Türkçe", or the code itself when Meta adds one the app does not know. */
export function languageName(code: string): string {
    return TEMPLATE_LANGUAGE_NAMES[code] ?? code;
}

/** Languages matching a search by name or code, the app's own first. */
export function searchLanguages(q: string): { code: string; name: string }[] {
    const needle = fold(q.trim());
    return Object.entries(TEMPLATE_LANGUAGE_NAMES)
        .filter(
            ([code, name]) =>
                !needle ||
                fold(name).includes(needle) ||
                code.toLowerCase().startsWith(needle),
        )
        .map(([code, name]) => ({ code, name }));
}
