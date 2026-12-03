import { byText } from './by-text.ts';
import type { Locale } from './config';
import { validationMessages } from './messages/tr/validation.ts';
import { schemaMessage } from './schema-messages.ts';

const turkish = byText(validationMessages);

/**
 * A validation message of the API in the panel's language. What the request
 * schema says is reworded in both languages; English, and a message without
 * a translation, otherwise stay as the API wrote them.
 */
export function validationMessage(locale: Locale, message: string): string {
    const text = schemaMessage(locale, message);
    return locale === 'en' || text !== message ? text : turkish(message);
}
