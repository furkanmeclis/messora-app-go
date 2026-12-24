import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    draftOfOverrides,
    overrideCount,
    overridesOf,
    sameOverrides,
    withKey,
} from './plan-overrides.ts';

test('overrides survive the form unchanged', () => {
    const raw = { users: 50, contacts: 0, features: { custom_smtp: false } };
    const d = draftOfOverrides(raw);
    assert.deepEqual(d, {
        limits: { users: 50, contacts: 0 },
        features: { custom_smtp: false },
    });
    assert.deepEqual(overridesOf(d), raw);
    assert.equal(overrideCount(d), 3);
});

test('a company without own limits sends an empty object', () => {
    for (const raw of [null, undefined, {}, { features: {} }])
        assert.deepEqual(overridesOf(draftOfOverrides(raw)), {});
});

test('0 (no limit) and off are values of their own, not "as in the plan"', () => {
    assert.deepEqual(withKey({ users: 5 }, 'users', 0), { users: 0 });
    assert.deepEqual(withKey({ webhooks: true }, 'webhooks', false), {
        webhooks: false,
    });
    assert.deepEqual(withKey({ users: 5 }, 'users', undefined), {});
});

test('the order of the keys does not matter', () => {
    const a = draftOfOverrides({ users: 1, contacts: 2 });
    const b = draftOfOverrides({ contacts: 2, users: 1 });
    assert.ok(sameOverrides(a, b));
    assert.ok(!sameOverrides(a, draftOfOverrides({ users: 1 })));
    assert.ok(!sameOverrides(a, draftOfOverrides({ users: 1, contacts: 3 })));
});
