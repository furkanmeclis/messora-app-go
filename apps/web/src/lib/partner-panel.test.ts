import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Schemas } from './types.ts';
import {
    addDays,
    adjustBody,
    balanceTone,
    chartRows,
    companyNameOptions,
    creditStateKey,
    customerBody,
    deliveryRate,
    formatCost,
    grantBody,
    monthStart,
    profilePatch,
    statusTone,
    templateChange,
    todayIn,
    usageQuery,
    usageRange,
} from './partner-panel.ts';

test('todayIn uses the workspace time zone', () => {
    const at = new Date('2026-12-01T22:30:00Z');
    assert.equal(todayIn('Europe/Istanbul', at), '2026-12-02');
    assert.equal(todayIn('UTC', at), '2026-12-01');
    assert.equal(todayIn('Not/AZone', at), '2026-12-01');
    assert.equal(monthStart('2026-12-17'), '2026-12-01');
    assert.equal(addDays('2026-03-01', -1), '2026-02-28');
});

test('usageRange: presets, explicit days, bounds and the default period', () => {
    const today = '2026-12-02';
    assert.deepEqual(usageRange({}, today), {
        from: '2026-11-03',
        to: today,
        groupBy: 'day',
        preset: '30',
    });
    assert.equal(usageRange({ range: 'month' }, today).from, '2026-12-01');
    const q = usageRange({ range: '90' }, today);
    assert.equal(q.from, '2026-09-04');
    assert.equal(q.groupBy, 'week');
    // Explicit days win; swapped ones are put in order; at most 366 days.
    const e = usageRange({ from: '2026-12-01', to: '2026-01-01' }, today);
    assert.deepEqual(
        [e.from, e.to, e.groupBy, e.preset],
        ['2026-01-01', '2026-12-01', 'month', null],
    );
    assert.equal(
        usageRange({ from: '2020-01-01', to: '2026-12-01' }, today).from,
        '2025-11-30',
    );
    assert.equal(usageRange({ group_by: 'week' }, today).groupBy, 'week');
    assert.equal(usageRange({ group_by: 'year' }, today).groupBy, 'day');
    assert.equal(usageRange({ from: 'bad' }, today).preset, '30');
});

test('usageQuery keeps only known filters', () => {
    const r = { from: '2026-12-01', to: '2026-12-31', groupBy: 'day' as const };
    assert.equal(
        usageQuery(r, { q: '  acc ', status: 'nope', cursor: 'c1', limit: 25 }),
        'from=2026-12-01&to=2026-12-31&group_by=day&q=acc&cursor=c1&limit=25',
    );
    assert.equal(
        usageQuery(r, { status: 'suspended' }),
        'from=2026-12-01&to=2026-12-31&group_by=day&status=suspended',
    );
});

const msgs = (p: Partial<Schemas['PartnerUsageMessages']>) => ({
    total: 0,
    queued: 0,
    sent: 0,
    delivered: 0,
    read: 0,
    failed: 0,
    unknown: 0,
    ...p,
});

test('deliveryRate counts delivered and read of what Meta reported', () => {
    assert.equal(deliveryRate(msgs({})), null);
    assert.equal(deliveryRate(msgs({ queued: 5 })), null);
    assert.equal(
        deliveryRate(msgs({ delivered: 2, read: 1, failed: 1 })),
        0.75,
    );
});

test('formatCost lists each currency', () => {
    const none = { estimated: true, amounts: [], priced: 0, unpriced: 0 };
    assert.equal(formatCost(none, 'en-US'), '—');
    const two = {
        ...none,
        amounts: [
            { currency: 'EUR', amount: '1.500000' },
            { currency: 'USD', amount: '0.012300' },
        ],
    };
    assert.equal(formatCost(two, 'en-US'), '€1.50 + $0.0123');
});

test('chartRows folds the statuses into delivered, in flight and failed', () => {
    const zero = {
        granted: 0,
        consumed: 0,
        released: 0,
        reserved: 0,
        expired: 0,
        adjusted: 0,
        unlimited: 0,
    };
    const rows = chartRows([
        {
            period: '2026-12-01',
            messages: msgs({
                total: 7,
                delivered: 2,
                read: 1,
                sent: 1,
                queued: 1,
                unknown: 1,
                failed: 1,
            }),
            credits: { ...zero, consumed: 6, released: 2 },
            meta_cost: { estimated: true, amounts: [], priced: 0, unpriced: 0 },
        },
    ]);
    assert.deepEqual(rows[0], {
        period: '2026-12-01',
        delivered: 3,
        sent: 3,
        failed: 1,
        consumed: 6,
        released: 2,
        granted: 0,
    });
});

test('balanceTone and statusTone', () => {
    assert.equal(balanceTone({ available: 0 }, 10), 'empty');
    assert.equal(balanceTone({ available: 5 }, 10), 'low');
    assert.equal(balanceTone({ available: 5 }, null), 'ok');
    assert.equal(statusTone('read'), 'success');
    assert.equal(statusTone('failed'), 'destructive');
    assert.equal(statusTone('unknown'), 'warning');
    assert.equal(statusTone('queued'), 'muted');
});

test('grantBody needs an amount, a future expiry and a reason', () => {
    const today = '2026-12-02';
    assert.deepEqual(
        grantBody({ amount: 0, expires: '2027-01-01', reason: 'x' }, today),
        {
            error: 'amount',
        },
    );
    assert.deepEqual(
        grantBody({ amount: 10, expires: '', reason: 'x' }, today),
        {
            error: 'expiry',
        },
    );
    assert.deepEqual(
        grantBody({ amount: 10, expires: '2026-12-01', reason: 'x' }, today),
        {
            error: 'expiryPast',
        },
    );
    assert.deepEqual(
        grantBody({ amount: 10, expires: '2027-01-01', reason: ' ' }, today),
        {
            error: 'reason',
        },
    );
    const ok = grantBody(
        { amount: 10, expires: '2027-01-01', reason: ' Package ' },
        today,
    );
    assert.ok('body' in ok);
    assert.equal(ok.body.amount, 10);
    assert.equal(ok.body.reason, 'Package');
    assert.ok(
        Date.parse(ok.body.expires_at!) >
            Date.parse('2027-01-01T00:00:00Z') - 86_400_000,
    );
});

test('adjustBody: signed, a reason, an expiry only when adding', () => {
    const today = '2026-12-02';
    assert.deepEqual(
        adjustBody({ amount: 0, expires: '', reason: 'x' }, today),
        {
            error: 'amountNonZero',
        },
    );
    assert.deepEqual(
        adjustBody({ amount: -5, expires: '', reason: '' }, today),
        {
            error: 'reason',
        },
    );
    assert.deepEqual(
        adjustBody({ amount: -5, expires: '', reason: 'Refund' }, today),
        {
            body: { amount: -5, reason: 'Refund' },
        },
    );
    assert.deepEqual(
        adjustBody({ amount: 5, expires: '', reason: 'Bonus' }, today),
        {
            error: 'expiry',
        },
    );
    const ok = adjustBody(
        { amount: 5, expires: '2027-02-01', reason: 'Bonus' },
        today,
    );
    assert.ok('body' in ok && ok.body.expires_at);
});

test('customerBody and profilePatch', () => {
    assert.deepEqual(
        customerBody({ externalId: ' ', name: 'A', displayName: '' }),
        {
            error: 'externalId',
        },
    );
    assert.deepEqual(
        customerBody({ externalId: 'acc-1', name: ' A ', displayName: '' }),
        {
            body: { external_id: 'acc-1', name: 'A' },
        },
    );
    const c = {
        display_name: 'Yıldız',
        daily_limit: 100,
        credit_low_threshold: null,
        unlimited_credits: false,
    };
    assert.deepEqual(
        profilePatch(c, {
            displayName: 'Yıldız',
            dailyLimit: 100,
            threshold: null,
            unlimited: false,
        }),
        {},
    );
    assert.deepEqual(
        profilePatch(c, {
            displayName: 'Yıldız Ltd',
            dailyLimit: null,
            threshold: 50,
            unlimited: true,
        }),
        {
            display_name: 'Yıldız Ltd',
            daily_limit: null,
            credit_low_threshold: 50,
            unlimited_credits: true,
        },
    );
    assert.deepEqual(
        profilePatch(c, {
            displayName: '',
            dailyLimit: 1,
            threshold: 1,
            unlimited: false,
        }),
        {
            error: 'name',
        },
    );
    assert.deepEqual(
        profilePatch(c, {
            displayName: 'x',
            dailyLimit: 0,
            threshold: 1,
            unlimited: false,
        }),
        {
            error: 'limit',
        },
    );
});

test('companyNameOptions lists header then body variables', () => {
    const t = {
        variables: { named: false, header: ['1'], body: ['1', '2'] },
    } as Schemas['PartnerTemplate'];
    assert.deepEqual(companyNameOptions(t), ['header.1', 'body.1', 'body.2']);
});

test('creditStateKey: unlimited sends are counted, not charged', () => {
    const c = { amount: 2, unlimited: true } as const;
    assert.equal(creditStateKey({ ...c, state: 'reserved' }), 'unlimited');
    assert.equal(creditStateKey({ ...c, state: 'consumed' }), 'unlimited');
    assert.equal(creditStateKey({ ...c, state: 'released' }), 'uncounted');
    assert.equal(
        creditStateKey({ amount: 2, unlimited: false, state: 'consumed' }),
        'consumed',
    );
});

test('templateChange keeps a language’s own cost to that language', () => {
    const row = {
        credits: 3,
        cost_source: 'template',
        language: 'en',
        company_name: { variable: 'body.1', source: 'mapped' },
    } as const;
    const same = { credits: 4, variable: 'body.1' };
    assert.deepEqual(
        templateChange({ ...row, cost_source: 'language' }, same),
        {
            credits: 4,
            language: 'en',
        },
    );
    assert.deepEqual(templateChange(row, same), { credits: 4 });
    // Only what changed is sent.
    assert.deepEqual(templateChange(row, { ...same, credits: 3 }), {});
    assert.deepEqual(templateChange(row, { credits: null, variable: null }), {
        variable: null,
    });
});
