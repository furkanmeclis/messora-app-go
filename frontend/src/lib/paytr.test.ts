import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    isBillingPage,
    isPaymentReturnPage,
    PAYTR_ORIGIN,
    paytrFrameOrigin,
} from './paytr.ts';

test('only the billing pages may frame PayTR', () => {
    assert.equal(isBillingPage('/settings/billing'), true);
    assert.equal(isBillingPage('/settings/billing/payment-success'), true);
    assert.equal(isBillingPage('/settings/billing-other'), false);
    assert.equal(isBillingPage('/settings'), false);
    assert.equal(isBillingPage('/inbox'), false);
});

test('the return pages have English addresses', () => {
    assert.equal(
        isPaymentReturnPage('/settings/billing/payment-success'),
        true,
    );
    assert.equal(
        isPaymentReturnPage('/settings/billing/payment-failed/'),
        true,
    );
    assert.equal(isPaymentReturnPage('/settings/billing'), false);
    assert.equal(
        isPaymentReturnPage('/settings/billing/odeme-basarili'),
        false,
    );
});

test('the frame origin is a plain origin or PayTR', () => {
    assert.equal(paytrFrameOrigin(undefined), PAYTR_ORIGIN);
    assert.equal(paytrFrameOrigin(''), PAYTR_ORIGIN);
    assert.equal(
        paytrFrameOrigin('http://localhost:8099'),
        'http://localhost:8099',
    );
    assert.equal(
        paytrFrameOrigin('https://www.paytr.com/'),
        'https://www.paytr.com',
    );
    assert.equal(
        paytrFrameOrigin("https://x.test 'unsafe-inline'"),
        PAYTR_ORIGIN,
    );
    assert.equal(paytrFrameOrigin('javascript:alert(1)'), PAYTR_ORIGIN);
    assert.equal(paytrFrameOrigin('https://x.test/path'), PAYTR_ORIGIN);
});
