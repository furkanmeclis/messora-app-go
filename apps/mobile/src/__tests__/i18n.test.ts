import config from '../../app.config';
import { deviceLocale, locales } from '@/i18n/config';
import { dictionaries } from '@/i18n/messages';
import { createTranslator, isOne } from '@/i18n/translate';

function leaves(obj: unknown, prefix = ''): [string, string][] {
    if (typeof obj === 'string') return [[prefix, obj]];
    return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
        leaves(v, prefix ? `${prefix}.${k}` : k),
    );
}

const vars = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort();

describe.each(locales.filter((l) => l !== 'en'))('%s dictionary', (locale) => {
    const en = new Map(leaves(dictionaries.en));
    const other = new Map(leaves(dictionaries[locale]));

    it('has exactly the English keys', () => {
        expect([...other.keys()].sort()).toEqual([...en.keys()].sort());
    });

    it('no message is empty and placeholders match', () => {
        for (const [key, msg] of en) {
            const o = other.get(key)!;
            expect(msg.trim()).not.toBe('');
            expect(o.trim()).not.toBe('');
            expect({ key, vars: vars(o) }).toEqual({ key, vars: vars(msg) });
        }
    });

    if (locale !== 'tr') {
        it('keeps the plural forms of English', () => {
            for (const [key, msg] of en) {
                expect({
                    key,
                    forms: other.get(key)!.split('|').length,
                }).toEqual({ key, forms: msg.split('|').length });
            }
        });
    }
});

describe('translator', () => {
    it('interpolates and falls back to the key', () => {
        const t = createTranslator(dictionaries.en, 'en');
        expect(t('workspace.added', { name: 'Acme' })).toBe('Acme added');
        // @ts-expect-error unknown keys are a type error, and shown as-is
        expect(t('nope.missing')).toBe('nope.missing');
    });

    it('speaks Turkish', () => {
        const t = createTranslator(dictionaries.tr, 'tr');
        expect(t('nav.inbox')).toBe('Gelen kutusu');
    });

    it('picks plural forms without Intl.PluralRules', () => {
        expect(isOne(1, 'en')).toBe(true);
        expect(isOne(0, 'en')).toBe(false);
        expect(isOne(0, 'de')).toBe(false);
        expect(isOne(0, 'fr')).toBe(true);
        expect(isOne(1, 'fr')).toBe(true);
        expect(isOne(2, 'fr')).toBe(false);
        expect(isOne(1, 'es')).toBe(true);
        expect(isOne(2, 'it')).toBe(false);
    });
});

describe('device locale', () => {
    it('picks the first supported language, else English', () => {
        expect(deviceLocale([{ languageCode: 'tr' }])).toBe('tr');
        expect(
            deviceLocale([{ languageCode: 'nl' }, { languageCode: 'tr' }]),
        ).toBe('tr');
        expect(deviceLocale([{ languageCode: 'de' }])).toBe('de');
        expect(deviceLocale([{ languageCode: 'FR' }])).toBe('fr');
        expect(deviceLocale([{ languageCode: 'nl' }])).toBe('en');
        expect(deviceLocale([])).toBe('en');
    });
});

test('the stores and the system settings list every language the app speaks', () => {
    // expo-localization writes them to CFBundleLocalizations (iOS) and the
    // Android localeConfig (per-app language, Android 13+).
    const entry = config.plugins?.find(
        (p) => Array.isArray(p) && p[0] === 'expo-localization',
    ) as [string, { supportedLocales?: string[] }] | undefined;
    expect(entry?.[1].supportedLocales).toEqual([...locales]);
});
