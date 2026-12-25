import { intlLocale, isLocale } from '../i18n/config.ts';

/** The languages Meta takes for a template, by its codes. */
export const TEMPLATE_LANGUAGES =
    'af sq ar az bn bg ca zh_CN zh_HK zh_TW hr cs da nl en en_GB en_US et fil fi fr ka de el gu ha he hi hu id ga it ja kn kk rw_RW ko ky_KG lo lv lt mk ms ml mr nb fa pl pt_BR pt_PT pa ro ru sr sk sl es es_AR es_ES es_MX sw sv ta te th tr uk ur uz vi zu'.split(
        ' ',
    );

/** A template language's name in the reader's language ("en_US" → "English
 * (United States)"); the code when it is not one. */
export function templateLanguageName(code: string, locale: string): string {
    try {
        const name = new Intl.DisplayNames(
            isLocale(locale) ? intlLocale(locale) : 'en-GB',
            { type: 'language', languageDisplay: 'standard' },
        ).of(code.replace('_', '-'));
        return name
            ? name.charAt(0).toLocaleUpperCase(locale) + name.slice(1)
            : code;
    } catch {
        return code;
    }
}

/** Every language by name; current stays in the list when Meta's list
 * does not have it. */
export function templateLanguageOptions(
    locale: string,
    current?: string,
): { value: string; label: string }[] {
    const codes = new Set(TEMPLATE_LANGUAGES);
    if (current) codes.add(current);
    return [...codes]
        .map((value) => ({ value, label: templateLanguageName(value, locale) }))
        .sort((a, b) => a.label.localeCompare(b.label, locale));
}
