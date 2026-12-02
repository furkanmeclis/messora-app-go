import type { Locale } from './config';
import { validationMessages } from './messages/tr/validation.ts';

const PLACEHOLDER: Record<string, string> = {
    '%d': '(-?\\d+)',
    '%s': '(.+?)',
    '%q': '"(.+?)"',
    '%.1f': '([\\d.]+)',
};

/** Listed messages with placeholders (or an open end) as expressions. */
const patterns: [RegExp, string][] = Object.entries(validationMessages)
    .filter(([en]) => /%(d|s|q|\.1f)/.test(en) || en.endsWith(': '))
    .map(([en, tr]) => {
        const source = en
            .split(/(%d|%s|%q|%\.1f)/)
            .map(
                (part) =>
                    PLACEHOLDER[part] ??
                    part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
            )
            .join('');
        return en.endsWith(': ')
            ? [new RegExp(`^${source}(.*)$`, 's'), `${tr}{1}`]
            : [new RegExp(`^${source}$`), tr];
    });

/**
 * A validation message of the API in the panel's language. English, and a
 * message without a translation, stay as the API wrote them.
 */
export function validationMessage(locale: Locale, message: string): string {
    if (locale === 'en') return message;
    const exact = validationMessages[message];
    if (exact) return exact;
    for (const [re, text] of patterns) {
        const m = re.exec(message);
        if (m) return text.replace(/\{(\d)\}/g, (_, i: string) => m[+i] ?? '');
    }
    return message;
}
