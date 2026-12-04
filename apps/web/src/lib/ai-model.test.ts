import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ownModelLabel, profileModel, usableProviders } from './ai-model.ts';

const providers = [
    { id: 'a', name: 'Our OpenAI', enabled: true },
    { id: 'b', name: 'Old key', enabled: false },
];
const own = { default_provider_id: 'a', default_model: 'm1' };

test('only enabled connections of a plan with own keys are usable', () => {
    assert.deepEqual(
        usableProviders(providers, true).map((p) => p.id),
        ['a'],
    );
    assert.deepEqual(usableProviders(providers, false), []);
});

test('a choice without a usable connection has no label', () => {
    const usable = usableProviders(providers, true);
    assert.equal(
        ownModelLabel(usable, { provider_id: 'a', model: 'm1' }),
        'Our OpenAI · m1',
    );
    for (const provider_id of [null, 'b', 'unknown'])
        assert.equal(ownModelLabel(usable, { provider_id, model: 'm1' }), null);
});

test('what a profile answers with', () => {
    const p = { provider_id: null, model: null, system_ai: false };
    assert.equal(profileModel(providers, { ...p, system_ai: true }, own), null);
    // The stored choice stays, but a switched-off connection answers nothing.
    assert.equal(
        profileModel(
            providers,
            { provider_id: 'b', model: 'm2', system_ai: true },
            own,
        ),
        null,
    );
    assert.deepEqual(profileModel(providers, p, own), {
        source: 'default',
        label: 'Our OpenAI · m1',
    });
    assert.deepEqual(
        profileModel(providers, { ...p, provider_id: 'a', model: 'm2' }, own),
        { source: 'profile', label: 'Our OpenAI · m2' },
    );
});
