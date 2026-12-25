import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    canBuy,
    canCancel,
    canResume,
    defaultSelection,
    headlinePrice,
    money,
    needsHigherPlan,
    offerBadge,
    rightSource,
    subtotal,
    trialOffer,
    type Offer,
    type OfferPrice,
} from './extension-offer.ts';

const monthly = (month: string, currency = 'USD'): OfferPrice => ({
    model: 'subscription',
    currency,
    month,
    year: '0.00',
});

const offer = (o: Partial<Offer> = {}): Offer => ({
    state: 'purchasable',
    included_in: [],
    ...o,
});

test('two monthly packs at $5 and $8 make $13 a month', () => {
    const s = subtotal([monthly('5.00'), monthly('8.00')]);
    assert.deepEqual(s, { currency: 'USD', month: '13.00', once: null });
    assert.equal(money(s.month, s.currency, 'en'), '$13');
});

test('a Turkish company sees the subtotal in TL', () => {
    const s = subtotal([monthly('200.00', 'TRY'), monthly('320.50', 'TRY')]);
    assert.equal(s.currency, 'TRY');
    assert.equal(s.month, '520.50');
    assert.match(money(s.month, s.currency, 'tr') ?? '', /₺\s?520,50/);
});

test('one-time prices add up apart; members without a price add nothing', () => {
    const s = subtotal([
        monthly('5.00'),
        { model: 'one_time', currency: 'USD', once: '49.99' },
        undefined,
        { model: 'one_time', currency: 'USD', once: '0.01' },
    ]);
    assert.deepEqual(s, { currency: 'USD', month: '5.00', once: '50.00' });
    assert.deepEqual(subtotal([]), {
        currency: null,
        month: null,
        once: null,
    });
});

test('a hidden extension shows "on a higher plan" and cannot be bought', () => {
    const o = offer({ state: 'hidden', included_in: ['growth'] });
    assert.deepEqual(offerBadge(false, o), { kind: 'upgrade' });
    assert.equal(canBuy(o), false);
    assert.equal(trialOffer(o), null);
});

test('sold without a price: another plan is the only way', () => {
    const o = offer({ included_in: ['growth', 'pro'] });
    assert.equal(needsHigherPlan(o), true);
    assert.deepEqual(offerBadge(false, o), { kind: 'upgrade' });
    const priced = offer({ ...o, price: monthly('30.00') });
    assert.equal(needsHigherPlan(priced), false);
    const trial = offer({ ...o, trial_days: 14, trial_available: true });
    assert.equal(needsHigherPlan(trial), false);
    assert.equal(needsHigherPlan(offer()), false);
});

test('badges: included, free, owned, purchasable with its price', () => {
    assert.deepEqual(offerBadge(false, offer({ state: 'included' })), {
        kind: 'included',
    });
    assert.deepEqual(offerBadge(true, offer({ state: 'included' })), {
        kind: 'free',
    });
    assert.deepEqual(offerBadge(false, offer({ state: 'owned' })), {
        kind: 'owned',
    });
    const p = monthly('30.00');
    assert.deepEqual(offerBadge(false, offer({ price: p })), {
        kind: 'purchasable',
        price: p,
    });
    assert.deepEqual(headlinePrice(p, 'en'), { text: '$30', per: 'month' });
    assert.deepEqual(
        headlinePrice(
            { model: 'one_time', currency: 'USD', once: '9.50' },
            'en',
        ),
        { text: '$9.50', per: 'once' },
    );
    assert.equal(headlinePrice(undefined, 'en'), null);
});

test('buying: a price is needed, a purchase or a permanent right stops it, a trial does not', () => {
    const p = monthly('30.00');
    assert.equal(canBuy(offer({ price: p })), true);
    assert.equal(canBuy(offer()), false);
    assert.equal(canBuy(offer({ state: 'included', price: p })), false);
    const right = {
        state: 'active' as const,
        model: null,
        cancel_at_period_end: false,
    };
    assert.equal(
        canBuy(
            offer({
                state: 'owned',
                price: p,
                right: {
                    ...right,
                    source: 'trial',
                    ends_at: '2027-01-01T00:00:00Z',
                },
            }),
        ),
        true,
    );
    assert.equal(
        canBuy(
            offer({
                state: 'owned',
                price: p,
                right: { ...right, source: 'admin', ends_at: null },
            }),
        ),
        false,
    );
    assert.equal(
        canBuy(
            offer({
                price: p,
                right: {
                    ...right,
                    source: 'purchase',
                    state: 'pending',
                    ends_at: null,
                },
            }),
        ),
        false,
    );
});

test('trial, cancel and resume follow the right', () => {
    assert.equal(
        trialOffer(offer({ trial_days: 7, trial_available: true })),
        7,
    );
    assert.equal(
        trialOffer(offer({ trial_days: 7, trial_available: false })),
        null,
    );
    const bought = offer({
        state: 'owned',
        right: {
            source: 'purchase',
            state: 'active',
            model: 'subscription',
            ends_at: '2027-01-01T00:00:00Z',
            cancel_at_period_end: false,
            price: '30.00',
            currency: 'USD',
        },
    });
    assert.equal(canCancel(bought), true);
    assert.equal(canResume(bought), false);
    const cancelled = offer({
        ...bought,
        right: { ...bought.right!, cancel_at_period_end: true },
    });
    assert.equal(canCancel(cancelled), false);
    assert.equal(canResume(cancelled), true);
    assert.equal(rightSource(bought), 'purchase');
    assert.equal(rightSource(offer({ state: 'included' })), 'plan');
});

test('a package page checks only its own extension by default', () => {
    const buyable = [{ key: 'mcp' }, { key: 'mcp-inbox' }, { key: 'mcp-crm' }];
    assert.deepEqual([...defaultSelection('mcp', buyable)], ['mcp']);
    // The page's own extension is owned or included: nothing is checked.
    assert.deepEqual(
        [
            ...defaultSelection('mcp', [
                { key: 'mcp-inbox' },
                { key: 'mcp-crm' },
            ]),
        ],
        [],
    );
    assert.deepEqual([...defaultSelection('mcp', [])], []);
});
