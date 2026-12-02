import { intlLocale, type Locale } from './config.ts';

export type Numbers = {
    /** 1,234 / 1.234; `digits` limits the decimals (three by default). */
    number: (v: number | null | undefined, digits?: number) => string;
    /** A ratio (0–1): 12.5% / %12,5. */
    percent: (ratio: number | null | undefined, digits?: number) => string;
    /** A decimal string or number with its currency code: 1.25 USD. */
    amount: (
        v: string | number | null | undefined,
        currency?: string | null,
    ) => string;
};

/**
 * Numbers in the panel's language. The locale is explicit, so the server
 * and every browser render the same text. Unknown values become "—".
 */
export function createNumbers(locale: Locale): Numbers {
    const tag = intlLocale(locale);
    const format = (v: number, o: Intl.NumberFormatOptions = {}) =>
        new Intl.NumberFormat(tag, o).format(v);
    return {
        number: (v, digits) =>
            v == null ? '—' : format(v, { maximumFractionDigits: digits }),
        percent: (ratio, digits = 1) =>
            ratio == null
                ? '—'
                : format(ratio, {
                      style: 'percent',
                      maximumFractionDigits: digits,
                  }),
        amount: (v, currency) =>
            v == null || v === ''
                ? '—'
                : `${format(Number(v), { maximumFractionDigits: 4 })}${currency ? ` ${currency}` : ''}`,
    };
}
