import { apiTexts } from './api-texts.ts';
import { byText } from './by-text.ts';
import { locales, type Locale } from './config.ts';
import { validationMessages as english } from './messages/en/validation.ts';
import { validationMessages } from './messages/tr/validation.ts';
import { schemaMessage } from './schema-messages.ts';

const byLocale = Object.fromEntries(
    locales.map((l) => [
        l,
        l === 'tr'
            ? byText(validationMessages)
            : byText(l === 'en' ? english : (apiTexts[l]?.validation ?? {})),
    ]),
) as Record<Locale, (message: string) => string>;

/**
 * A validation message of the API in the panel's language. What the request
 * schema says is reworded in every language; a message without a translation
 * (in English: nearly all of them) otherwise stays as the API wrote it.
 */
export function validationMessage(locale: Locale, message: string): string {
    const text = schemaMessage(locale, message);
    return text !== message ? text : byLocale[locale](message);
}
