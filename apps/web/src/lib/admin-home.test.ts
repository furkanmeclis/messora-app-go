import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Translate } from '../i18n/translate.ts';
import {
    ADMIN_ACTIONS,
    ADMIN_LISTS,
    adminFigures,
    adminRows,
    adminSummary,
    adminWaitingCount,
    healthState,
    type AdminFormat,
} from './admin-home.ts';
import type { Schemas } from './types.ts';

type Overview = Schemas['PlatformOverview'];
type Attention = Schemas['PlatformAttention'];

// A key and its values, so a test can see which message was picked.
const t = ((k: string, v?: Record<string, unknown>) =>
    k + JSON.stringify(v ?? {})) as Translate;

const fmt: AdminFormat = {
    money: (amount, currency) => `${amount} ${currency}`,
    time: (iso) => `at ${iso}`,
};

const metric = (value: number, previous: number) => ({ value, previous });

const overview = (over: Partial<Overview> = {}): Overview => ({
    tenants: 10,
    active_tenants: 8,
    suspended_tenants: 0,
    trial_tenants: 2,
    users: 20,
    signups_7d: 1,
    active_support_sessions: 0,
    days: 7,
    attention: [],
    metrics: {
        signups: metric(0, 0),
        revenue: '0.00',
        previous_revenue: '0.00',
        revenue_try: '0.00',
        previous_revenue_try: '0.00',
        messages: metric(0, 0),
        failed_messages: metric(0, 0),
        companies_with_messages: metric(0, 0),
    },
    series: [],
    recent: [],
    ...over,
});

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
        overview({ attention: kinds.map((k) => row(k, 'warning')) }),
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
    const r = adminRows(
        overview({ attention: [row('my_tickets', 'critical', 2)] }),
        t,
        fmt,
    )[0]!;
    assert.equal(r.key, 'my_tickets');
    assert.equal(r.tone, 'danger');
    assert.ok(r.href?.startsWith('/tickets?assignee=me'));
    assert.match(r.title, /my_tickets/);
    assert.match(r.title, /"count":2/);
});

test('rows keep the API order and map levels to tones', () => {
    const rows = adminRows(
        overview({
            attention: [
                row('failed_cards', 'critical'),
                row('my_tickets', 'warning'),
                row('trials_ending', 'info'),
            ],
        }),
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
        overview({
            attention: [
                row('failed_cards', 'critical', 2, {
                    amount: '40.00',
                    amount_try: '120.00',
                }),
                row('errors', 'critical', 3, { at: '2026-12-22T10:00:00Z' }),
                row('trials_ending', 'info', 1, {
                    at: '2026-12-25T00:00:00Z',
                }),
            ],
        }),
        t,
        fmt,
    );
    const [cards, errors, trials] = [rows3[0]!, rows3[1]!, rows3[2]!];
    assert.equal(cards.detail, '40.00 USD + 120.00 TRY');
    assert.match(errors.detail!, /adminHome\.attention\.lastSeen/);
    assert.match(errors.detail!, /at 2026-12-22T10:00:00Z/);
    assert.match(trials.detail!, /adminHome\.attention\.nextDue/);
});

test('info kinds are not counted as waiting', () => {
    const o = overview({
        attention: [
            row('failed_cards', 'critical'),
            row('my_tickets', 'warning', 4),
            row('trials_ending', 'info'),
            row('feedback', 'info'),
        ],
    });
    assert.equal(adminWaitingCount(o), 2);
    assert.equal(adminWaitingCount(overview()), 0);
});

test('figures in the spec order; zero in both periods is hidden', () => {
    assert.deepEqual(adminFigures(overview()), []);
    const figs = adminFigures(
        overview({
            metrics: {
                ...overview().metrics,
                signups: metric(3, 1),
                messages: metric(0, 0),
                companies_with_messages: metric(2, 0),
                revenue: '12.50',
                previous_revenue: '0.00',
            },
        }),
    );
    assert.deepEqual(
        figs.map((f) => f.key),
        ['signups', 'revenue', 'companies'],
    );
    const revenue = figs.find((f) => f.key === 'revenue')!;
    assert.equal(revenue.value, 12.5);
    assert.equal(revenue.previous, 0);
    assert.deepEqual(revenue.money, {
        currency: 'USD',
        amount: '12.50',
        previous: '0.00',
    });
    assert.equal(revenue.other, undefined);
});

test('revenue in dollars with lira beside it, or lira alone', () => {
    const base = overview().metrics;
    const both = adminFigures(
        overview({
            metrics: {
                ...base,
                revenue: '10.00',
                previous_revenue: '20.00',
                revenue_try: '300.00',
            },
        }),
    )[0]!;
    assert.equal(both.money?.currency, 'USD');
    assert.equal(both.value, 10);
    assert.equal(both.previous, 20);
    assert.deepEqual(both.other, { currency: 'TRY', amount: '300.00' });

    const lira = adminFigures(
        overview({
            metrics: {
                ...base,
                revenue_try: '0.00',
                previous_revenue_try: '450.00',
            },
        }),
    )[0]!;
    assert.equal(lira.key, 'revenue');
    assert.equal(lira.money?.currency, 'TRY');
    assert.equal(lira.value, 0);
    assert.equal(lira.previous, 450);
    assert.equal(lira.other, undefined);
});

test('the summary names the most pressing of three things', () => {
    assert.equal(adminSummary(overview(), t), null);
    assert.equal(
        adminSummary(
            overview({ attention: [row('trials_ending', 'info', 3)] }),
            t,
        ),
        null,
    );
    const errors = adminSummary(
        overview({ attention: [row('errors', 'critical', 3)] }),
        t,
    );
    assert.equal(errors, 'adminHome.summary.errors{"count":3}');
    const cards = adminSummary(
        overview({
            attention: [
                row('errors', 'critical', 3),
                row('failed_cards', 'critical', 2),
            ],
        }),
        t,
    );
    assert.equal(cards, 'adminHome.summary.failedCards{"count":2}');
    const tickets = adminSummary(
        overview({
            attention: [
                row('failed_cards', 'critical', 2),
                row('overdue_tickets', 'critical', 1),
            ],
        }),
        t,
    );
    assert.equal(tickets, 'adminHome.summary.overdueTickets{"count":1}');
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
