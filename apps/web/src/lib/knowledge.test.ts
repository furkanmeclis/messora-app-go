import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { createTranslator } from '../i18n/translate.ts';
import { contentText, isProblem, plainText, problemText } from './knowledge.ts';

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

const { en } = await import('../i18n/messages/en/index.ts');
const t = createTranslator(en, 'en');

test('every problem the API document names has words', () => {
    const spec = readFileSync(
        join(import.meta.dirname, '../../../../packages/openapi/openapi.yaml'),
        'utf8',
    );
    const at = spec.indexOf('    KnowledgeProblem:\n');
    const codes = spec
        .slice(at, spec.indexOf('    KnowledgeSource:\n', at))
        .replace(/\([^)]*\)/g, '')
        .match(/(?:sites|Files|Limits): [^.]*/g)!
        .flatMap((s) => s.split(': ')[1]!.split(','))
        .map((s) => s.trim());
    assert.ok(codes.length > 18, String(codes));
    assert.deepEqual(
        codes.filter((c) => !isProblem(t, c)),
        [],
    );
    assert.equal(problemText(t, 'new_one'), t('knowledge.problems.other'));
});

test('content tells the progress of a read, then the count', () => {
    const s = {
        kind: 'website',
        status: 'reading',
        documents: 10,
        documents_pending: 4,
    } as never as Parameters<typeof contentText>[1];
    assert.equal(contentText(t, s), '6 of 10 pages read');
    assert.equal(contentText(t, { ...s, status: 'ready' }), '10 pages');
});

test('an excerpt has no heading marks', () => {
    assert.equal(plainText('## Kargo\n\n#1 ürün'), 'Kargo\n\n#1 ürün');
});
