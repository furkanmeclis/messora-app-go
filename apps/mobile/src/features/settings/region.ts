// The region (ISO 3166-1 alpha-2 country) of a person or a company: the
// same rules as the server's region package and the panel's lib/region.ts.
import type { Locale } from '@/i18n/config';

import { COUNTRIES, countryNames } from './country-names.gen';

/** Türkiye: lira with KDV and the KVKK disclosure. */
export const TURKEY = 'TR';

export type LegalLinkKind = 'terms' | 'privacy' | 'kvkk';

type Links = { privacy: string; terms: string; kvkk?: string | null };

/** The website's legal pages in the reader's language (Turkish at the root). */
export function siteLegalLinks(locale: Locale): Required<Links> {
    const site = 'https://messora.tech';
    const base = locale === 'tr' ? site : `${site}/${locale}`;
    return {
        privacy: `${base}/legal/privacy-policy`,
        terms: `${base}/legal/terms`,
        kvkk: `${base}/legal/kvkk-notice`,
    };
}

/**
 * The legal pages a person of the region is shown: everyone the terms and
 * the privacy policy, a person in Türkiye also the KVKK disclosure.
 */
export function legalLinksFor(
    country: string | null | undefined,
    links: Links,
): { kind: LegalLinkKind; href: string }[] {
    const out: { kind: LegalLinkKind; href: string }[] = [
        { kind: 'terms', href: links.terms },
        { kind: 'privacy', href: links.privacy },
    ];
    if (country === TURKEY && links.kvkk)
        out.push({ kind: 'kvkk', href: links.kvkk });
    return out;
}

const DEFAULTS: Record<string, { locale: Locale; timezone: string }> = {
    TR: { locale: 'tr', timezone: 'Europe/Istanbul' },
    DE: { locale: 'de', timezone: 'Europe/Berlin' },
    AT: { locale: 'de', timezone: 'Europe/Vienna' },
    CH: { locale: 'de', timezone: 'Europe/Zurich' },
    FR: { locale: 'fr', timezone: 'Europe/Paris' },
    IT: { locale: 'it', timezone: 'Europe/Rome' },
    ES: { locale: 'es', timezone: 'Europe/Madrid' },
};

/** The suggested language and time zone of a region. */
export function regionDefaults(country: string): {
    locale: Locale;
    timezone: string;
} {
    return DEFAULTS[country] ?? { locale: 'en', timezone: 'UTC' };
}

/** A country's name in the reader's language; the code when unknown. */
export function countryName(code: string, locale: Locale): string {
    return countryNames[locale][code] ?? countryNames.en[code] ?? code;
}

/** Every country, sorted by its name in the reader's language. */
export function countryList(locale: Locale): { code: string; name: string }[] {
    return COUNTRIES.map((code) => ({
        code,
        name: countryName(code, locale),
    })).sort((a, b) => a.name.localeCompare(b.name, locale));
}
