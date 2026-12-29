import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categoryRefusal } from './campaign-category.ts';

test('a refused start names both categories and costs', () => {
    assert.deepEqual(
        categoryRefusal({
            ok: false,
            code: 'TEMPLATE_CATEGORY_CHANGED',
            fieldErrors: {
                approved_category: 'UTILITY',
                current_category: 'MARKETING',
                approved_cost: '1.000000',
                current_cost: '6.000000',
                currency: 'USD',
                eligible: '0',
            },
        }),
        {
            approved: 'UTILITY',
            current: 'MARKETING',
            approvedCost: '1.000000',
            currentCost: '6.000000',
            currency: 'USD',
            eligible: 0,
        },
    );
});

test('a cost that cannot be priced is null, never zero', () => {
    const r = categoryRefusal({
        ok: false,
        code: 'TEMPLATE_CATEGORY_CHANGED',
        fieldErrors: {
            approved_category: 'UTILITY',
            current_category: 'MARKETING',
        },
    });
    assert.equal(r?.currentCost, null);
    assert.equal(r?.eligible, undefined);
});

test('any other answer is not a category refusal', () => {
    assert.equal(categoryRefusal({ ok: true }), null);
    assert.equal(categoryRefusal({ ok: false, code: 'CONFLICT' }), null);
    assert.equal(
        categoryRefusal({ ok: false, code: 'TEMPLATE_CATEGORY_CHANGED' }),
        null,
    );
});
