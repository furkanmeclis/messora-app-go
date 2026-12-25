import { apiTexts } from './api-texts.ts';
import { byText } from './by-text.ts';
import { locales, type Locale } from './config.ts';

/**
 * What the API's request schema says about a value, written for developers
 * ("minimum string length is 1"), as [pattern, English, Turkish] for people.
 */
const REASONS: [string, string, string][] = [
    [
        'minimum string length is 1',
        'This field is required.',
        'Bu alan zorunlu.',
    ],
    [
        'minimum string length is %d',
        'Enter at least {1} characters.',
        'En az {1} karakter girin.',
    ],
    [
        'maximum string length is %d',
        'Enter at most {1} characters.',
        'En fazla {1} karakter girin.',
    ],
    ['number must be at least %s', 'Enter {1} or more.', 'En az {1} girin.'],
    ['number must be at most %s', 'Enter {1} or less.', 'En fazla {1} girin.'],
    [
        'number must be more than %s',
        'Enter more than {1}.',
        '{1} değerinden büyük bir sayı girin.',
    ],
    [
        'number must be less than %s',
        'Enter less than {1}.',
        '{1} değerinden küçük bir sayı girin.',
    ],
    [
        'minimum number of items is 1',
        'Choose at least one.',
        'En az bir seçim yapın.',
    ],
    [
        'minimum number of items is %d',
        'Choose at least {1}.',
        'En az {1} seçim yapın.',
    ],
    [
        'maximum number of items is %d',
        'Choose at most {1}.',
        'En fazla {1} seçim yapın.',
    ],
    [
        'duplicate items found',
        'The same value is entered twice.',
        'Aynı değer iki kez girilmiş.',
    ],
    [
        'string doesn\'t match the format "email"%s',
        'Enter a valid e-mail address.',
        'Geçerli bir e-posta adresi girin.',
    ],
    [
        'string doesn\'t match the format "uri"%s',
        'Enter a valid address (https://…).',
        'Geçerli bir adres girin (https://…).',
    ],
    [
        'string doesn\'t match the format "date"%s',
        'Enter a valid date.',
        'Geçerli bir tarih girin.',
    ],
    [
        'string doesn\'t match the format "date-time"%s',
        'Enter a valid date and time.',
        'Geçerli bir tarih ve saat girin.',
    ],
    [
        "string doesn't match the %s",
        'The format is not valid.',
        'Biçim geçerli değil.',
    ],
    [
        'value doesn\'t match any schema from "%s"',
        'This value is not valid.',
        'Bu değer geçerli değil.',
    ],
    ['value must be an integer', 'Enter a whole number.', 'Tam sayı girin.'],
    ['value must be a number', 'Enter a number.', 'Sayı girin.'],
    [
        'value is not one of the allowed values %s',
        'Choose one of the options.',
        'Seçeneklerden birini seçin.',
    ],
    ['Value is not nullable', 'This field is required.', 'Bu alan zorunlu.'],
    ['property "%s" is missing', 'This field is required.', 'Bu alan zorunlu.'],
];

const texts = Object.fromEntries(
    locales.map((l) => [
        l,
        byText(
            Object.fromEntries(
                REASONS.map(([k, en, tr]) => [
                    k,
                    l === 'tr' ? tr : (apiTexts[l]?.schema[k] ?? en),
                ]),
            ),
        ),
    ]),
) as Record<Locale, (message: string) => string>;

/** A schema message for people; any other text stays as it is. */
export function schemaMessage(locale: Locale, message: string): string {
    return texts[locale](message);
}
