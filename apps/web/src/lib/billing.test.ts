import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    billingBanner,
    formatIBAN,
    formatMoney,
    fromMinor,
    isBillingError,
    toMinor,
    trialPausingNames,
    withTax,
    hasTax,
    taxLabel,
    perThousandMinor,
    trialInfo,
} from './billing.ts';

test('amounts convert between decimal strings and minor units', () => {
    assert.equal(toMinor('3588.00'), 358800);
    assert.equal(toMinor('2990'), 299000);
    assert.equal(toMinor('12.5'), 1250);
    assert.equal(toMinor('-0.05'), -5);
    assert.equal(toMinor('1,50'), 150);
    assert.equal(toMinor('abc'), null);
    assert.equal(toMinor('1.234'), null);
    assert.equal(fromMinor(358800), '3588.00');
    assert.equal(fromMinor(-5), '-0.05');
    assert.equal(fromMinor(7), '0.07');
});

const add = (rate_percent: string) => ({ rate_percent, included: false });
const inside = (rate_percent: string) => ({ rate_percent, included: true });

test('a tax is added to the price and rounded half up to a cent', () => {
    assert.deepEqual(withTax('69.00', add('20')), {
        net: 6900,
        tax: 1380,
        total: 8280,
    });
    assert.equal(withTax('0.03', add('20'))?.tax, 1); // 0.6
    assert.equal(withTax('0.02', add('20'))?.tax, 0); // 0.4
    assert.equal(withTax('1.05', add('10'))?.tax, 11); // 10.5 (banker's: 10)
    assert.equal(withTax('1.25', add('10'))?.tax, 13); // 12.5 (banker's: 12)
    assert.equal(withTax('1.00', add('0.5'))?.tax, 1); // 0.5
    assert.equal(withTax('69.00', add('0'))?.total, 6900);
    assert.equal(withTax('x', add('20')), null);
});

test('a price that includes the tax is what is paid', () => {
    assert.deepEqual(withTax('69.00', inside('20')), {
        net: 5750,
        tax: 1150,
        total: 6900,
    });
    assert.deepEqual(withTax('29.00', inside('20')), {
        net: 2417, // 2416.67
        tax: 483,
        total: 2900,
    });
    assert.deepEqual(withTax('11.90', inside('19')), {
        net: 1000,
        tax: 190,
        total: 1190,
    });
});

test('money and IBANs are formatted for people', () => {
    assert.equal(formatMoney('82.80', 'USD', 'en'), '$82.80');
    assert.match(formatMoney(8280, 'USD', 'tr'), /82,80/);
    assert.match(formatMoney('82.80', 'USD', 'de'), /^82,80\s\$$/);
    assert.equal(formatMoney(null, 'USD'), '—');
    // Documents of before the changeover stay in lira.
    assert.equal(formatMoney(358800, 'TRY'), '3.588,00 TL');
    assert.equal(formatMoney('1234567.89', 'TRY'), '1.234.567,89 TL');
    assert.equal(formatMoney(358800, 'TRY', 'en'), 'TRY 3,588.00');
    assert.equal(
        formatIBAN('tr330006100519786457841326'),
        'TR33 0006 1005 1978 6457 8413 26',
    );
    assert.equal(
        formatIBAN('TR33 0006 1005 1978 6457 8413 26'),
        'TR33 0006 1005 1978 6457 8413 26',
    );
});

test('the most urgent billing banner wins', () => {
    const now = Date.parse('2026-11-28T12:00:00Z');
    assert.equal(billingBanner(null), null);
    assert.deepEqual(
        billingBanner({ read_only: true, subscription_status: 'read_only' }),
        { kind: 'read_only' },
    );
    assert.deepEqual(
        billingBanner({
            subscription_status: 'past_due',
            grace_ends_at: '2026-12-05T00:00:00Z',
        }),
        { kind: 'past_due', until: '2026-12-05T00:00:00Z' },
    );
    assert.deepEqual(
        billingBanner(
            {
                subscription_status: 'trial',
                trial_ends_at: '2026-11-30T12:00:00Z',
            },
            now,
        ),
        { kind: 'trial', until: '2026-11-30T12:00:00Z', days: 2 },
    );
    assert.equal(
        billingBanner(
            {
                subscription_status: 'trial',
                trial_ends_at: '2026-12-20T12:00:00Z',
            },
            now,
        ),
        null,
    );
    assert.equal(billingBanner({ subscription_status: 'active' }), null);
    // A cancelled subscription: only in its last week, instead of the trial's.
    const ending = {
        subscription_status: 'trial',
        trial_ends_at: '2026-12-01T12:00:00Z',
        subscription_ends_at: '2026-12-01T12:00:00Z',
    };
    assert.deepEqual(billingBanner(ending, now), {
        kind: 'ending',
        until: '2026-12-01T12:00:00Z',
    });
    assert.equal(
        billingBanner(
            { ...ending, subscription_ends_at: '2027-01-20T12:00:00Z' },
            now,
        ),
        null,
    );
    assert.equal(isBillingError('SUBSCRIPTION_READ_ONLY'), true);
    assert.equal(isBillingError('NOT_FOUND'), false);
});

test('the trial banner names the pausing extensions in the locale', () => {
    const plan = {
        trial_pausing_extensions: ['public-api', 'ai-agents', 'x-new'],
        trial_pausing_extension_names: {
            'public-api': { en: 'Public API', tr: 'Açık API' },
            'ai-agents': { en: 'AI Agents', tr: 'AI ajanları' },
        },
    };
    assert.deepEqual(trialPausingNames(plan, 'tr'), [
        'Açık API',
        'AI ajanları',
        'x-new',
    ]);
    assert.deepEqual(trialPausingNames(plan, 'de'), [
        'AI Agents',
        'Public API',
        'x-new',
    ]);
    assert.deepEqual(trialPausingNames(null, 'en'), []);
});

test('a thousand credits cost what the pack of a thousand costs', () => {
    assert.equal(perThousandMinor('593.00', 1000), 59_300);
    assert.equal(perThousandMinor('14.00', 1000), 1400);
    assert.equal(perThousandMinor('100.00', 3000), 3333);
    assert.equal(perThousandMinor('14.00', 0), 0);
    assert.equal(
        formatMoney(perThousandMinor('593.00', 1000), 'TRY', 'tr'),
        '593,00 TL',
    );
});

test('the tax is named in the reader’s language, and not at all at 0 %', () => {
    assert.equal(taxLabel('KDV', 'tr'), 'KDV');
    assert.equal(taxLabel('KDV', 'de'), 'MwSt.');
    assert.equal(taxLabel('KDV', 'en'), 'VAT');
    assert.equal(taxLabel('Sales tax', 'de'), 'Sales tax');
    assert.equal(hasTax({ rate_percent: '20' }), true);
    assert.equal(hasTax({ rate_percent: '0.00' }), false);
});

test('a running trial has an end and the days left', () => {
    const now = Date.parse('2026-05-01T12:00:00Z');
    const until = '2026-05-11T12:00:00Z';
    const plan = { subscription_status: 'trial', trial_ends_at: until };
    assert.deepEqual(trialInfo(plan, now), { until, days: 10 });
    assert.equal(trialInfo(plan, Date.parse(until) + 1000)?.days, 0);
    assert.equal(
        trialInfo({ ...plan, subscription_status: 'active' }, now),
        null,
    );
    assert.equal(trialInfo(null, now), null);
});
