import { apiTexts } from './api-texts.ts';
import { byText } from './by-text.ts';
import { locales, type Locale } from './config.ts';
import { validationMessages } from './messages/tr/validation.ts';
import { schemaMessage } from './schema-messages.ts';

const byLocale = Object.fromEntries(
    locales.map((l) => [
        l,
        l === 'tr'
            ? byText(validationMessages)
            : byText(apiTexts[l]?.validation ?? {}),
    ]),
) as Record<Locale, (message: string) => string>;

/**
 * A validation message of the API in the panel's language. What the request
 * schema says is reworded in every language; English, and a message without
 * a translation, otherwise stay as the API wrote them.
 */
export function validationMessage(locale: Locale, message: string): string {
    const text = schemaMessage(locale, message);
    return locale === 'en' || text !== message
        ? text
        : byLocale[locale](message);
}
