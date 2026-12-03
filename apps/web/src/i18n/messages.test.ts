import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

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
const tr = await load('./messages/tr/index.ts', 'tr');

test('both languages have the same messages', () => {
    assert.ok(en.size > 5000);
    assert.deepEqual(
        [...en.keys()].filter((k) => !tr.has(k)),
        [],
    );
    assert.deepEqual(
        [...tr.keys()].filter((k) => !en.has(k)),
        [],
    );
});

test('no message is empty in one language only', () => {
    const empty = [...en.keys()].filter(
        (k) => !en.get(k)!.trim() !== !tr.get(k)?.trim(),
    );
    assert.deepEqual(empty, []);
});

test('both languages use the same variables', () => {
    // {{name}} is a template's own placeholder, shown as it is.
    const vars = (s: string) =>
        [...new Set(s.match(/(?<!\{)\{\w+\}(?!\})/g) ?? [])].sort().join();
    const different = [...en.keys()].filter(
        (k) => vars(en.get(k)!) !== vars(tr.get(k) ?? ''),
    );
    assert.deepEqual(different, []);
});
