import { byText } from './by-text.ts';
import type { Locale } from './config';
import { validationMessages } from './messages/tr/validation.ts';

const turkish = byText(validationMessages);

/**
 * A validation message of the API in the panel's language. English, and a
 * message without a translation, stay as the API wrote them.
 */
export function validationMessage(locale: Locale, message: string): string {
    return locale === 'en' ? message : turkish(message);
}
