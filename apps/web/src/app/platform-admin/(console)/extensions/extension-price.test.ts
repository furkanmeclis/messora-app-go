import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    centsOf,
    priceBody,
    priceDraftOf,
    validatePrice,
    type PriceDraft,
} from './extension-price.ts';

const draft = (p: Partial<PriceDraft>): PriceDraft => ({
    model: 'free',
    month: '',
    year: '',
    once: '',
    trialDays: '0',
    ...p,
});

test('a subscription without a monthly price is rejected', () => {
    assert.equal(
        validatePrice(draft({ model: 'subscription' })).month,
        'required',
    );
    assert.equal(
        validatePrice(draft({ model: 'subscription', month: '0' })).month,
        'required',
    );
    assert.deepEqual(
        validatePrice(draft({ model: 'subscription', month: '15' })),
        {},
    );
});

test('a one-time extension needs its price', () => {
    assert.equal(validatePrice(draft({ model: 'one_time' })).once, 'required');
    assert.deepEqual(
        validatePrice(draft({ model: 'one_time', once: '49,90' })),
        {},
    );
});

test('amounts and trials are checked', () => {
    assert.equal(
        validatePrice(draft({ model: 'subscription', month: '1.234' })).month,
        'invalid',
    );
    assert.equal(
        validatePrice(
            draft({ model: 'subscription', month: '5', trialDays: '61' }),
        ).trialDays,
        'invalid',
    );
    assert.equal(
        validatePrice(draft({ model: 'free', trialDays: '7' })).trialDays,
        'invalid',
    );
});

test('the body carries cents; the form reads them back', () => {
    assert.equal(centsOf('15,5'), 1550);
    assert.equal(centsOf(''), null);
    assert.deepEqual(
        priceBody(
            draft({
                model: 'subscription',
                month: '15',
                year: '',
                trialDays: '14',
            }),
        ),
        {
            pricing: {
                model: 'subscription',
                price_month_cents: 1500,
                price_year_cents: null,
            },
            trial_days: 14,
        },
    );
    assert.deepEqual(priceBody(draft({ model: 'free', trialDays: '3' })), {
        pricing: { model: 'free' },
        trial_days: 0,
    });
    assert.deepEqual(
        priceDraftOf({ model: 'one_time', price_once_cents: 4900 }, 0),
        draft({ model: 'one_time', once: '49.00' }),
    );
});
