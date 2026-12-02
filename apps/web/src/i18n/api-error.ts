import type { Locale } from './config';
import { dictionaries } from './messages';
import { validationMessage } from './validation';

/**
 * An API error in the user's language. English keeps the API's own (more
 * specific) wording; other languages translate by code, and validation
 * details by their text.
 */
export function apiErrorText(
    locale: Locale,
    code: string,
    message: string,
): string {
    if (locale === 'en') return message;
    const errors = dictionaries[locale].errors as Record<string, string>;
    const detail = validationMessage(locale, message);
    return errors[code]?.replace('{detail}', () => detail) ?? detail;
}
