// The region (ISO 3166-1 alpha-2 country) of a company or a person: the
// same rules as the server's internal/platform/region package.
import { zoneCountries } from './zones.gen.ts';

/** Türkiye: lira with KDV and the KVKK disclosure. */
export const TURKEY = 'TR';

const COUNTRY = /^[A-Z]{2}$/;

/** The region of a locale tag ("de-AT" → AT, bare "tr" → TR), else null. */
export function regionOfLocale(tag: string): string | null {
    const parts = tag.trim().split(/[-_]/).filter(Boolean);
    if (parts.length === 0) return null;
    for (const p of parts.slice(1)) {
        if (p.length === 2) {
            const c = p.toUpperCase();
            return COUNTRY.test(c) ? c : null;
        }
    }
    return parts.length === 1 && parts[0]!.toLowerCase() === 'tr'
        ? TURKEY
        : null;
}

/**
 * The region suggested at sign-up: the time zone's country first, then the
 * first language that names one. The person confirms it.
 */
export function suggestRegion(
    navigatorLanguages: readonly string[],
    timeZone: string,
): string | null {
    const byZone = zoneCountries[timeZone.trim()];
    if (byZone) return byZone;
    for (const l of navigatorLanguages) {
        const c = regionOfLocale(l);
        if (c) return c;
    }
    return null;
}

export type LegalLinkKind = 'terms' | 'privacy' | 'kvkk';

/**
 * The legal pages a person of the region is shown: everyone the terms and
 * the privacy policy, a person in Türkiye also the KVKK disclosure.
 */
export function legalLinksFor(
    country: string | null | undefined,
    links: { privacy: string; terms: string; kvkk?: string | null },
): { kind: LegalLinkKind; href: string }[] {
    const out: { kind: LegalLinkKind; href: string }[] = [
        { kind: 'terms', href: links.terms },
        { kind: 'privacy', href: links.privacy },
    ];
    if (country === TURKEY && links.kvkk) {
        out.push({ kind: 'kvkk', href: links.kvkk });
    }
    return out;
}

const DEFAULTS: Record<string, { locale: string; timezone: string }> = {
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
    locale: string;
    timezone: string;
} {
    return DEFAULTS[country] ?? { locale: 'en', timezone: 'UTC' };
}
