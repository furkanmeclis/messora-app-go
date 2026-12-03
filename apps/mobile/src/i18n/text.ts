import type { Locale } from './config';

/**
 * Prepares a label for the `uppercase` text style: React Native turns "i"
 * into "I" whatever the language, so Turkish gets its "İ" here.
 */
export function beforeUppercase(s: string, locale: Locale): string {
    return locale === 'tr' ? s.replace(/i/g, 'İ') : s;
}

/**
 * Text to search in: lower case without Turkish letters and accents, so
 * "istanbul" finds "İstanbul" and "Istanbul" whatever the language.
 */
export function fold(s: string): string {
    return s
        .replace(/[İI]/g, 'i')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/ı/g, 'i');
}
