import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    benefitDraftOf,
    benefitOf,
    EMPTY_BENEFIT,
    validateBenefit,
} from './extension-benefit.ts';

test('an extension is required; values are checked by benefit', () => {
    assert.equal(validateBenefit(EMPTY_BENEFIT).extension, 'required');
    const d = { ...EMPTY_BENEFIT, extension: 'webhooks' };
    assert.deepEqual(validateBenefit(d), {});
    assert.equal(
        validateBenefit({ ...d, benefit: 'percent', percent: '120' }).percent,
        'invalid',
    );
    assert.equal(
        validateBenefit({ ...d, benefit: 'amount', amount: '0' }).amount,
        'invalid',
    );
    assert.equal(validateBenefit({ ...d, months: '121' }).months, 'invalid');
});

test('the API body: months or for good, amounts with two decimals', () => {
    assert.deepEqual(
        benefitOf({
            ...EMPTY_BENEFIT,
            extension: 'mcp',
            benefit: 'amount',
            amount: '5,5',
            months: '3',
        }),
        { extension: 'mcp', benefit: 'amount', amount: '5.50', months: 3 },
    );
    assert.deepEqual(
        benefitOf({
            ...EMPTY_BENEFIT,
            extension: 'mcp',
            benefit: 'percent',
            percent: '20',
        }),
        { extension: 'mcp', benefit: 'percent', percent: '20', months: null },
    );
    assert.deepEqual(
        benefitDraftOf({ extension: 'mcp', benefit: 'free', months: 6 }),
        { ...EMPTY_BENEFIT, extension: 'mcp', months: '6' },
    );
});
