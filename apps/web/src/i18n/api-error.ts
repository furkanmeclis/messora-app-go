import type { Locale } from './config';
import { dictionaries } from './messages';
import { validationMessage } from './validation';

/** The API's own message when only its details say what is wrong. */
const INVALID_REQUEST = 'Invalid request';

/**
 * An API error in the user's language. English keeps the API's own (more
 * specific) wording; other languages translate by code, and validation
 * details by their text. "Invalid request" says nothing to a person in any
 * language: the first detail speaks instead, and a refused link token reads
 * as a broken link.
 */
export function apiErrorText(
    locale: Locale,
    code: string,
    message: string,
    details: { field?: string; message?: string }[] = [],
): string {
    const dictionary = dictionaries[locale];
    const errors = dictionary.errors as Record<string, string>;
    if (message === INVALID_REQUEST) {
        if (details.some((d) => d.field === 'token'))
            return dictionary.auth.brokenLink;
        const first = details.find((d) => d.message)?.message;
        if (!first || first === INVALID_REQUEST)
            return dictionary.common.checkInput;
        return errors.VALIDATION_ERROR!.replace('{detail}', () =>
            validationMessage(locale, first),
        );
    }
    if (locale === 'en') return message;
    const detail = validationMessage(locale, message);
    return errors[code]?.replace('{detail}', () => detail) ?? detail;
}
