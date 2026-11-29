import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    createBody,
    draftOf,
    fromGiB,
    GIB,
    isDirty,
    patchOf,
    toGiB,
    validate,
    yearlyWarning,
    type PlanLike,
} from './plan-editor.ts';

const plan: PlanLike = {
    key: 'growth',
    name_tr: 'Büyüme',
    name_en: 'Growth',
    description_tr: '',
    description_en: '',
    sort_order: 20,
    limits: { users: 5, storage_bytes: 20 * GIB },
    features: { webhooks: true },
    currency: 'TRY',
    price_monthly: '1990.00',
    price_yearly: null,
    custom_pricing: false,
    active: true,
    public: true,
};

test('a draft lists every catalogue key, new ones off or unlimited', () => {
    const d = draftOf(
        plan,
        ['users', 'storage_bytes', 'contacts'],
        ['webhooks', 'mcp_server'],
    );
    assert.deepEqual(d.limits, {
        users: 5,
        storage_bytes: 20 * GIB,
        contacts: 0,
    });
    assert.deepEqual(d.features, { webhooks: true, mcp_server: false });
    assert.equal(d.price_yearly, '');
    assert.equal(draftOf(null, [], []).active, true);
});

test('only changes are patched', () => {
    const base = draftOf(
        plan,
        ['users', 'storage_bytes'],
        ['webhooks', 'public_api'],
    );
    assert.deepEqual(patchOf(base, base), {});
    assert.equal(isDirty(base, base), false);
    const d = {
        ...base,
        name_en: ' Growth+ ',
        price_yearly: '19900,5',
        limits: { ...base.limits, users: 10 },
        features: { ...base.features, public_api: true },
    };
    assert.deepEqual(patchOf(base, d), {
        name_en: 'Growth+',
        price_yearly: '19900.5',
        limits: { users: 10 },
        features: { public_api: true },
    });
    assert.equal(isDirty(base, d), true);
    // Clearing a price sends null.
    assert.deepEqual(patchOf(base, { ...base, price_monthly: '' }), {
        price_monthly: null,
    });
});

test('validation names the broken fields', () => {
    const d = draftOf(null, ['users'], []);
    const e = validate(
        {
            ...d,
            key: 'Bad Key',
            price_monthly: '12.345',
            limits: { users: -1 },
        },
        true,
    );
    assert.equal(e.key, 'key');
    assert.equal(e.name_tr, 'required');
    assert.equal(e.price_monthly, 'price');
    assert.equal(e['limits.users'], 'limit');
    const ok = validate(draftOf(plan, ['users'], []), false);
    assert.deepEqual(ok, {});
});

test('a yearly price above twelve months is flagged', () => {
    const d = draftOf(plan, [], []);
    assert.equal(yearlyWarning({ ...d, price_yearly: '19900' }), false);
    assert.equal(yearlyWarning({ ...d, price_yearly: '30000' }), true);
});

test('storage converts between GiB and bytes', () => {
    assert.equal(toGiB(20 * GIB), 20);
    assert.equal(fromGiB(1.5), 1.5 * GIB);
    assert.equal(createBody(draftOf(plan, [], [])).price_yearly, null);
});
