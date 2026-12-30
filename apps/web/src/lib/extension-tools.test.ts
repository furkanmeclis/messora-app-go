import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import {
    connectErrorKey,
    mapField,
    mappingTargets,
    pointName,
    syncErrorKey,
} from './extension-tools.ts';
import type { MessageKey } from '../i18n/translate.ts';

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
const { dictionaries } = await import('../i18n/messages/index.ts');
const { createTranslator } = await import('../i18n/translate.ts');

test('an action beside its own card is named without the extension', () => {
    assert.equal(pointName('Example: add note'), 'Add note');
    assert.equal(pointName('Örnek: not ekle'), 'Not ekle');
    assert.equal(pointName('Örnek: işaretle'), 'işaretle');
    assert.equal(pointName('Add note'), 'Add note');
});

test('every failure has a text in every language', () => {
    for (const [locale, dict] of Object.entries(dictionaries)) {
        const t = createTranslator(dict, locale as 'en');
        for (const key of [
            ...['auth', 'forbidden', 'unreachable', 'remote_error', 'invalid'],
            ...['rate_limited', 'revoked', 'timeout', 'new_code'],
        ].map(syncErrorKey))
            assert.notEqual(t(key as MessageKey), key, `${locale} ${key}`);
        for (const key of ['denied', 'expired', 'unreachable', 'x'].map(
            connectErrorKey,
        ))
            assert.notEqual(t(key as MessageKey), key, `${locale} ${key}`);
        for (const v of mappingTargets('a', 'b', [], '').vars) {
            const key = `contacts.segments.fields.${v}`;
            assert.notEqual(t(key as MessageKey), key, `${locale} ${key}`);
        }
    }
});

test('a contact field takes one source', () => {
    const m = mapField({ stage: 'var1', source: 'var2' }, 'source', 'var1');
    assert.deepEqual(m, { source: 'var1' });
    assert.deepEqual(mapField(m, 'source', ''), {});
});

test('a mapping offers its own field once and keeps the chosen one', () => {
    const own = 'attr:example_crm_stage';
    const to = mappingTargets(
        'example-crm',
        'stage',
        ['city', 'example_crm_stage'],
        'attr:gone',
    );
    assert.equal(to.own, own);
    assert.deepEqual(to.attributes, ['attr:city', 'attr:gone']);
});
