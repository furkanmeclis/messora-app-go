import {
    legalLinksFor,
    regionDefaults,
    siteLegalLinks,
} from '@/features/settings/region';

const links = siteLegalLinks('tr');

describe('region', () => {
    it('shows the KVKK disclosure to people in Türkiye', () => {
        expect(legalLinksFor('TR', links).map((l) => l.kind)).toEqual([
            'terms',
            'privacy',
            'kvkk',
        ]);
        expect(legalLinksFor('DE', links).map((l) => l.kind)).toEqual([
            'terms',
            'privacy',
        ]);
    });

    it('falls back to privacy and terms without a region', () => {
        expect(legalLinksFor(undefined, links).map((l) => l.kind)).toEqual([
            'terms',
            'privacy',
        ]);
    });

    it('builds the website addresses in the reader’s language', () => {
        expect(siteLegalLinks('tr').kvkk).toBe(
            'https://messora.tech/legal/kvkk-notice',
        );
        expect(siteLegalLinks('de').privacy).toBe(
            'https://messora.tech/de/legal/privacy-policy',
        );
    });

    it('suggests the language and time zone of a region', () => {
        expect(regionDefaults('DE')).toEqual({
            locale: 'de',
            timezone: 'Europe/Berlin',
        });
        expect(regionDefaults('TR')).toEqual({
            locale: 'tr',
            timezone: 'Europe/Istanbul',
        });
        expect(regionDefaults('US')).toEqual({ locale: 'en', timezone: 'UTC' });
    });
});
