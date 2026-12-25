import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Translate } from '../i18n/translate.ts';
import {
    ADMIN_ACTIONS,
    ADMIN_LISTS,
    adminRows,
    adminWaitingCount,
    healthState,
    moneyMetrics,
    type AdminFormat,
} from './admin-home.ts';
import type { Schemas } from './types.ts';

type Attention = Schemas['PlatformAttention'];

// A key and its values, so a test can see which message was picked.
const t = ((k: string, v?: Record<string, unknown>) =>
    k + JSON.stringify(v ?? {})) as Translate;

const fmt: AdminFormat = {
    money: (amount, currency) => `${amount} ${currency}`,
    time: (iso) => `at ${iso}`,
};

const row = (
    kind: Attention['kind'],
    level: Attention['level'],
    count = 1,
    extra: Partial<Attention> = {},
): Attention => ({ kind, level, count, ...extra });

test('every attention kind opens a filtered list with one action', () => {
    // Record<kind, …> makes the compiler list every kind; here each one
    // must lead somewhere real and turn into a row with a link.
    const kinds = Object.keys(ADMIN_LISTS) as Attention['kind'][];
    assert.ok(kinds.length >= 18);
    for (const k of kinds) {
        assert.match(ADMIN_LISTS[k], /^\/[a-z]/, k);
        assert.ok(ADMIN_ACTIONS[k], k);
    }
    const rows = adminRows(
        kinds.map((k) => row(k, 'warning')),
        t,
        fmt,
    );
    assert.equal(rows.length, kinds.length);
    for (const r of rows) {
        assert.equal(r.href, ADMIN_LISTS[r.kind]);
        assert.ok(r.action?.startsWith('adminHome.actions.'), r.kind);
    }
});

test('my tickets open the tickets assigned to me', () => {
    assert.ok(ADMIN_LISTS.my_tickets.startsWith('/tickets?assignee=me'));
    const r = adminRows([row('my_tickets', 'critical', 2)], t, fmt)[0]!;
    assert.equal(r.key, 'my_tickets');
    assert.equal(r.tone, 'danger');
    assert.ok(r.href?.startsWith('/tickets?assignee=me'));
    assert.match(r.title, /my_tickets/);
    assert.match(r.title, /"count":2/);
});

test('rows keep the API order and map levels to tones', () => {
    const rows = adminRows(
        [
            row('failed_cards', 'critical'),
            row('my_tickets', 'warning'),
            row('trials_ending', 'info'),
        ],
        t,
        fmt,
    );
    assert.deepEqual(
        rows.map((r) => [r.kind, r.tone]),
        [
            ['failed_cards', 'danger'],
            ['my_tickets', 'warning'],
            ['trials_ending', 'info'],
        ],
    );
});

test('a row says the money it is about, else when', () => {
    const rows3 = adminRows(
        [
            row('failed_cards', 'critical', 2, {
                amount: '40.00',
                amount_try: '120.00',
            }),
            row('errors', 'critical', 3, { at: '2026-12-22T10:00:00Z' }),
            row('trials_ending', 'info', 1, {
                at: '2026-12-25T00:00:00Z',
            }),
        ],
        t,
        fmt,
    );
    const [cards, errors, trials] = [rows3[0]!, rows3[1]!, rows3[2]!];
    assert.equal(cards.detail, '40.00 USD + 120.00 TRY');
    assert.match(errors.detail!, /adminHome\.attention\.lastSeen/);
    assert.match(errors.detail!, /at 2026-12-22T10:00:00Z/);
    assert.match(trials.detail!, /adminHome\.attention\.nextDue/);
});

test('the heading counts every row the card lists', () => {
    const o = [
        row('failed_cards', 'critical'),
        row('my_tickets', 'warning', 4),
        row('trials_ending', 'info'),
        row('feedback', 'info'),
    ];
    assert.equal(adminWaitingCount(o), o.length);
    assert.equal(adminWaitingCount([]), 0);
});

test('money per currency: dollars, lira beside them, or lira alone', () => {
    const m = (
        revenue: string,
        previous_revenue: string,
        revenue_try: string,
        previous_revenue_try: string,
    ) =>
        moneyMetrics({
            revenue,
            previous_revenue,
            revenue_try,
            previous_revenue_try,
        });
    assert.deepEqual(m('0.00', '0.00', '0.00', '0.00'), [
        { currency: 'USD', value: 0, previous: 0 },
    ]);
    assert.deepEqual(m('12.50', '20.00', '300.00', '0.00'), [
        { currency: 'USD', value: 12.5, previous: 20 },
        { currency: 'TRY', value: 300, previous: 0 },
    ]);
    assert.deepEqual(m('0.00', '0.00', '0.00', '450.00'), [
        { currency: 'TRY', value: 0, previous: 450 },
    ]);
});

test('the health line is red only when a component is down', () => {
    assert.deepEqual(healthState(null), { state: 'unknown', failing: [] });
    assert.deepEqual(
        healthState({ components: { postgres: { status: 'ok' } } }),
        { state: 'ok', failing: [] },
    );
    assert.deepEqual(
        healthState({
            components: {
                postgres: { status: 'ok' },
                redis: { status: 'fail' },
            },
        }),
        { state: 'down', failing: ['redis'] },
    );
});
