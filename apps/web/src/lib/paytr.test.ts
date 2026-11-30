import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    isBillingPage,
    isPaymentReturnPage,
    PAYTR_ORIGIN,
    paytrFrameOrigin,
    resultPath,
} from './paytr.ts';

test('only the billing pages may frame PayTR', () => {
    assert.equal(isBillingPage('/settings/billing'), true);
    assert.equal(isBillingPage('/settings/billing/payment-success'), true);
    assert.equal(isBillingPage('/settings/billing-other'), false);
    assert.equal(isBillingPage('/settings'), false);
    assert.equal(isBillingPage('/inbox'), false);
});

test('the frame-exit page has an English address', () => {
    assert.equal(isPaymentReturnPage('/payment/return'), true);
    assert.equal(isPaymentReturnPage('/payment/return/'), true);
    assert.equal(
        isPaymentReturnPage('/settings/billing/payment-success'),
        false,
    );
    assert.equal(isPaymentReturnPage('/odeme/sonuc'), false);
});

test('the frame-exit page goes to the result page and keeps only safe values', () => {
    assert.equal(
        resultPath(
            new URLSearchParams(
                'status=success&order=CMSR1&workspace=0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b',
            ),
        ),
        '/settings/billing/payment-success?order=CMSR1&workspace=0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b',
    );
    assert.equal(
        resultPath(new URLSearchParams('status=failed&order=X1')),
        '/settings/billing/payment-failed?order=X1',
    );
    assert.equal(
        resultPath(new URLSearchParams('order=<x>&next=//evil.test')),
        '/settings/billing/payment-failed',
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
