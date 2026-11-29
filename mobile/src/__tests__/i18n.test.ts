import { deviceLocale } from '@/i18n/config';
import { dictionaries } from '@/i18n/messages';
import { createTranslator } from '@/i18n/translate';

function leaves(obj: unknown, prefix = ''): [string, string][] {
    if (typeof obj === 'string') return [[prefix, obj]];
    return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
        leaves(v, prefix ? `${prefix}.${k}` : k),
    );
}

describe('dictionaries', () => {
    const en = new Map(leaves(dictionaries.en));
    const tr = new Map(leaves(dictionaries.tr));

    it('Turkish has exactly the English keys', () => {
        expect([...tr.keys()].sort()).toEqual([...en.keys()].sort());
    });

    it('no message is empty and placeholders match', () => {
        for (const [key, msg] of en) {
            const other = tr.get(key)!;
            expect(msg.trim()).not.toBe('');
            expect(other.trim()).not.toBe('');
            const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
            expect({ key, vars: vars(other) }).toEqual({
                key,
                vars: vars(msg),
            });
        }
    });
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
});

describe('device locale', () => {
    it('picks the first supported language, else English', () => {
        expect(deviceLocale([{ languageCode: 'tr' }])).toBe('tr');
        expect(
            deviceLocale([{ languageCode: 'de' }, { languageCode: 'tr' }]),
        ).toBe('tr');
        expect(deviceLocale([{ languageCode: 'de' }])).toBe('en');
        expect(deviceLocale([])).toBe('en');
    });
});
