import { dictionaries } from '@/i18n/messages';
import { createTranslator } from '@/i18n/translate';

// Jest runs on Node; the app's tsconfig has no Node types, so the few
// Node calls this test needs are typed here.
declare const require: (id: string) => unknown;
declare const __dirname: string;
type Fs = {
    readdirSync(dir: string): string[];
    readFileSync(file: string, encoding: 'utf8'): string;
    statSync(path: string): { isDirectory(): boolean };
};
const fs = require('fs') as Fs;
const { join } = require('path') as { join(...parts: string[]): string };

// Hermes, the engine the app runs on, has Intl.DateTimeFormat,
// Intl.NumberFormat and Intl.Collator but not these. Jest runs on Node,
// where they exist, so a use of them passes the tests and crashes the app
// at launch.
const MISSING_ON_HERMES = [
    'PluralRules',
    'RelativeTimeFormat',
    'ListFormat',
    'DisplayNames',
    'Segmenter',
];

function sources(dir: string): string[] {
    return fs.readdirSync(dir).flatMap((name: string) => {
        const path = join(dir, name);
        if (fs.statSync(path).isDirectory()) {
            return name === '__tests__' ? [] : sources(path);
        }
        return /\.tsx?$/.test(name) ? [path] : [];
    });
}

test('the app uses no Intl API that Hermes lacks', () => {
    const offenders = sources(join(__dirname, '..')).filter((file) =>
        MISSING_ON_HERMES.some((api) =>
            fs.readFileSync(file, 'utf8').includes(`Intl.${api}`),
        ),
    );
    expect(offenders).toEqual([]);
});

test('plurals work without Intl.PluralRules', () => {
    const intl = Intl as unknown as Record<string, unknown>;
    const saved = intl.PluralRules;
    delete intl.PluralRules;
    try {
        const en = createTranslator(dictionaries.en, 'en');
        expect(en('developer.apiKeys.scopesCount', { count: 1 })).toBe(
            '1 scope',
        );
        expect(en('developer.apiKeys.scopesCount', { count: 3 })).toBe(
            '3 scopes',
        );
    } finally {
        intl.PluralRules = saved;
    }
});
