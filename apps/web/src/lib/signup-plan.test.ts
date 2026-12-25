import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanPlan } from './signup-plan.ts';

test('only what can be a plan key passes', () => {
    assert.equal(cleanPlan('pro'), 'pro');
    assert.equal(cleanPlan('growth-2026'), 'growth-2026');
    for (const v of [
        undefined,
        '',
        'Pro',
        'a b',
        '<b>',
        ['pro'],
        'x'.repeat(61),
    ])
        assert.equal(cleanPlan(v), undefined);
});
