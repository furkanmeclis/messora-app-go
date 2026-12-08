import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { locales } from './config.ts';

// The dictionaries import each other without file extensions.
registerHooks({
    resolve(specifier, context, next) {
        try {
            return next(specifier, context);
        } catch (err) {
            if (!specifier.startsWith('.')) throw err;
            try {
                return next(`${specifier}.ts`, context);
            } catch {
                return next(`${specifier}/index.ts`, context);
            }
        }
    },
});

const flat = (node: object, prefix = ''): [string, string][] =>
    Object.entries(node).flatMap(([k, v]) =>
        typeof v === 'string'
            ? [[prefix + k, v] as [string, string]]
            : flat(v as object, `${prefix}${k}.`),
    );
const load = async (path: string, name: string) =>
    new Map(flat(((await import(path)) as Record<string, object>)[name]!));

const en = await load('./messages/en/index.ts', 'en');
const others = await Promise.all(
    locales
        .filter((l) => l !== 'en')
        .map(
            async (l) =>
                [l, await load(`./messages/${l}/index.ts`, l)] as const,
        ),
);

// {{name}} is a template's own placeholder, shown as it is.
const vars = (s: string) =>
    [...new Set(s.match(/(?<!\{)\{\w+\}(?!\})/g) ?? [])].sort().join();

test('English has the messages to compare with', () => {
    assert.ok(en.size > 5000);
});

for (const [locale, other] of others) {
    test(`${locale} has the same messages as English`, () => {
        assert.deepEqual(
            [...en.keys()].filter((k) => !other.has(k)),
            [],
        );
        assert.deepEqual(
            [...other.keys()].filter((k) => !en.has(k)),
            [],
        );
    });

    test(`${locale}: no message is empty in one language only`, () => {
        const empty = [...en.keys()].filter(
            (k) => !en.get(k)!.trim() !== !other.get(k)?.trim(),
        );
        assert.deepEqual(empty, []);
    });

    test(`${locale} uses the same variables as English`, () => {
        const different = [...en.keys()].filter(
            (k) => vars(en.get(k)!) !== vars(other.get(k) ?? ''),
        );
        assert.deepEqual(different, []);
    });

    // Turkish nouns do not change after a number, so Turkish may use one
    // form; the other languages keep English's "one|other".
    if (locale !== 'tr') {
        test(`${locale} keeps the plural forms of English`, () => {
            const forms = (s: string) => s.split('|').length;
            const different = [...en.keys()].filter(
                (k) => forms(en.get(k)!) !== forms(other.get(k) ?? ''),
            );
            assert.deepEqual(different, []);
        });
    }
}
