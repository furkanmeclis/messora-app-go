import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Translate } from '../i18n/translate.ts';
import { createNumbers } from '../i18n/numbers.ts';
import {
    figureView,
    homeFigures,
    homeRows,
    summaryClause,
    visibleFigures,
    waitingCount,
    type HomeContext,
} from './home.ts';
import type { Schemas } from './types.ts';

type Overview = Schemas['OpsOverview'];

// A key and its values, so a test can see which message was picked.
const t = ((k: string, v?: Record<string, unknown>) =>
    k + JSON.stringify(v ?? {})) as Translate;

const NOW = Date.parse('2026-12-22T12:00:00Z');
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

const ctx = (over: Partial<HomeContext> = {}): HomeContext => ({
    mfaEnabled: true,
    setupCompleted: true,
    showSector: false,
    now: NOW,
    can: {
        channels: true,
        aiUsage: true,
        automations: true,
        templates: true,
    },
    ...over,
});

const conversations = (
    over: Partial<NonNullable<Overview['conversations']>> = {},
): NonNullable<Overview['conversations']> => ({
    awaiting_human: [],
    awaiting_human_total: 0,
    unassigned: [],
    unassigned_total: 0,
    waiting_reply: [],
    waiting_reply_total: 0,
    ai_active: 0,
    recent_inbound: [],
    recent_outbound: [],
    ...over,
});

const alerts = (
    over: Partial<NonNullable<Overview['alerts']>> = {},
): NonNullable<Overview['alerts']> => ({
    failed_jobs: 0,
    accounts: [],
    numbers: [],
    events: [],
    ...over,
});

const counts = {
    running: 0,
    preparing: 0,
    scheduled: 0,
    paused: 0,
    paused_limit: 0,
    paused_spam: 0,
    paused_offer: 0,
    completed_today: 0,
    failed_today: 0,
};

type Campaign = Schemas['OpsCampaign'];
const campaign = (over: Partial<Campaign>): Campaign => ({
    id: 'c1',
    name: 'New year',
    status: 'running',
    priority: 'normal',
    phone_number_id: 'p1',
    display_phone_number: '+905320000000',
    total_recipients: 100,
    counts: {},
    cost_micros: 0,
    currency: 'USD',
    spam_errors: 0,
    ...over,
});

const overview = (over: Partial<Overview> = {}): Overview => ({
    generated_at: new Date(NOW).toISOString(),
    ...over,
});

const waiter = (id: string, name: string, since: string) => ({
    conversation_id: id,
    contact_id: `k-${id}`,
    contact_name: name,
    phone_e164: '+905321111111',
    waiting_since: since,
    unread_count: 1,
    owner_type: 'none' as const,
    assignee_id: null,
    assignee_name: null,
});

const escalation = (id: string, name: string, at: string) => ({
    conversation_id: id,
    handoff_id: `h-${id}`,
    contact_id: `k-${id}`,
    contact_name: name,
    phone_e164: '+905322222222',
    reason: 'asked_for_human',
    reason_detail: '',
    escalated_at: at,
    assignee_id: null,
});

test('ranksDangerBeforeWarningBeforeInfo', () => {
    const rows = homeRows(
        overview({
            conversations: conversations({
                awaiting_human: [escalation('a', 'Ayşe', ago(30))],
                awaiting_human_total: 1,
                unassigned: [waiter('b', 'Ali', ago(300))],
                unassigned_total: 1,
                waiting_reply: [waiter('b', 'Ali', ago(300))],
                waiting_reply_total: 4,
            }),
            alerts: alerts({ failed_jobs: 2 }),
            automations: {
                running: [],
                running_total: 0,
                failed: [],
                failed_total: 3,
            },
        }),
        ctx({ mfaEnabled: false }),
        t,
        'en',
    );
    assert.deepEqual(
        rows.map((r) => r.tone),
        ['danger', 'warning', 'warning', 'warning', 'info'],
    );
    assert.equal(rows[0]!.kind, 'people');
    assert.equal(rows.at(-1)!.kind, 'mfa');
    // Within a tone the oldest first; rows without a time after them.
    assert.equal(rows[1]!.kind, 'waiting');
    assert.equal(rows[1]!.href, '/inbox?waiting=1');
    assert.match(rows[1]!.title, /"count":4/);
    assert.equal(rows[1]!.at, ago(300));
});

test('rows carry their own page and say how long the oldest waits', () => {
    const rows = homeRows(
        overview({
            conversations: conversations({
                awaiting_human: [escalation('a', 'Ayşe', ago(150))],
                awaiting_human_total: 4,
            }),
        }),
        ctx(),
        t,
        'en',
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.href, '/inbox?ai=waiting_human');
    assert.equal(rows[0]!.title, 'overview.home.rows.people{"count":4}');
    assert.equal(
        rows[0]!.detail,
        `overview.home.rows.longest${JSON.stringify({
            age: 'overview.home.age.hours{"count":2}',
        })}`,
    );
});

test('mergesSameMetaEventWithCount', () => {
    const rejected = {
        account_id: 'acc',
        account_name: 'Shop',
        phone_number_id: null,
        display_phone_number: '+905320000000',
        kind: 'template_change',
        template: 'welcome',
        status: 'REJECTED',
    };
    const rows = homeRows(
        overview({
            alerts: alerts({
                events: [
                    { ...rejected, id: 'e1', occurred_at: ago(60) },
                    { ...rejected, id: 'e2', occurred_at: ago(10) },
                ],
            }),
        }),
        ctx(),
        t,
        'en',
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.kind, 'template');
    assert.equal(rows[0]!.count, 2);
    assert.equal(rows[0]!.href, '/templates');
});

test('news from Meta is not a row', () => {
    const rows = homeRows(
        overview({
            alerts: alerts({
                events: [
                    {
                        id: 'e1',
                        account_id: 'acc',
                        account_name: 'Shop',
                        phone_number_id: null,
                        display_phone_number: null,
                        kind: 'template_change',
                        template: 'welcome',
                        status: 'APPROVED',
                        occurred_at: ago(5),
                    },
                ],
            }),
        }),
        ctx(),
        t,
        'en',
    );
    assert.deepEqual(rows, []);
});

test('account problems use Meta texts and need the channels permission to link', () => {
    const o = overview({
        alerts: alerts({
            accounts: [
                {
                    account_id: 'acc',
                    name: 'Shop',
                    status: 'disconnected',
                    last_error: null,
                    token_warning: null,
                    token_expires_at: null,
                },
            ],
        }),
    });
    const rows = homeRows(o, ctx(), t, 'en');
    assert.equal(rows[0]!.tone, 'danger');
    assert.equal(rows[0]!.kind, 'account');
    assert.equal(rows[0]!.href, '/settings/phone-numbers');
    const blind = homeRows(
        o,
        ctx({
            can: {
                channels: false,
                aiUsage: true,
                automations: true,
                templates: true,
            },
        }),
        t,
        'en',
    );
    assert.equal(blind[0]!.href, undefined);
    assert.equal(blind[0]!.action, undefined);
});

test('infoRowsDoNotCount', () => {
    const rows = homeRows(
        overview({ alerts: alerts({ failed_jobs: 1 }) }),
        ctx({ mfaEnabled: false, setupCompleted: false }),
        t,
        'en',
    );
    assert.deepEqual(rows.map((r) => r.kind).sort(), ['jobs', 'mfa', 'setup']);
    assert.equal(waitingCount(rows), 1);
});

test('mfaRowOnlyWhenDisabled', () => {
    const kinds = (on: boolean) =>
        homeRows(overview(), ctx({ mfaEnabled: on }), t, 'en').map(
            (r) => r.kind,
        );
    assert.deepEqual(kinds(false), ['mfa']);
    assert.deepEqual(kinds(true), []);
});

test('setupRowOnlyWhenNotCompleted', () => {
    const kinds = (done: boolean | null) =>
        homeRows(overview(), ctx({ setupCompleted: done }), t, 'en').map(
            (r) => r.kind,
        );
    assert.deepEqual(kinds(false), ['setup']);
    assert.deepEqual(kinds(true), []);
    // Not an owner: nothing to finish.
    assert.deepEqual(kinds(null), []);
});

test('sectorRowOnlyWhenShown', () => {
    const rows = homeRows(overview(), ctx({ showSector: true }), t, 'en');
    assert.deepEqual(
        rows.map((r) => [r.kind, r.tone, r.href]),
        [['sector', 'info', '/recommendations']],
    );
    assert.deepEqual(homeRows(overview(), ctx(), t, 'en'), []);
});

test('campaigns paused for a reason the user can act on are rows, the messaging limit is not', () => {
    const rows = homeRows(
        overview({
            campaigns: {
                counts: { ...counts, paused: 3, failed_today: 1 },
                queue: [],
                active: [
                    campaign({
                        id: 'm',
                        status: 'paused',
                        paused_reason: 'manual',
                    }),
                    campaign({
                        id: 's',
                        status: 'paused',
                        paused_reason: 'spam_protection',
                    }),
                    campaign({
                        id: 'l',
                        status: 'paused_limit',
                        paused_reason: 'messaging_limit',
                    }),
                    campaign({ id: 'r', status: 'running' }),
                ],
            },
        }),
        ctx(),
        t,
        'en',
    );
    assert.deepEqual(
        rows.map((r) => [r.kind, r.tone, r.href]),
        [
            ['campaign', 'warning', '/campaigns/m'],
            ['campaign', 'warning', '/campaigns/s'],
            ['campaign', 'warning', '/campaigns'],
        ],
    );
});

const metric = (value: number, previous: number) => ({ value, previous });

test('hidesFiguresWhenBothPeriodsZero', () => {
    const figures = homeFigures({
        inbound: metric(0, 0),
        closed: metric(4, 0),
    });
    assert.deepEqual(
        figures.map((f) => f.key),
        ['closed'],
    );
    assert.deepEqual(homeFigures(undefined), []);
    assert.deepEqual(visibleFigures([undefined, metric(0, 0)]), []);
});

test('at most six figures, in a fixed order', () => {
    const all = {
        campaign_read_rate: metric(5000, 4000),
        campaign_sent: metric(20, 10),
        inbound: metric(10, 8),
        outbound: metric(9, 8),
        first_response_seconds: metric(60, 90),
        closed: metric(9, 7),
    };
    const keys = (f: Parameters<typeof homeFigures>[0]) =>
        homeFigures(f).map((x) => x.key);
    assert.deepEqual(keys(all), [
        'inbound',
        'outbound',
        'firstResponse',
        'closed',
        'campaignSent',
        'readRate',
    ]);
    assert.deepEqual(keys({ ...all, ai_only: metric(3, 1) }), [
        'inbound',
        'outbound',
        'firstResponse',
        'closed',
        'aiOnly',
        'readRate',
    ]);
});

test('a period without a measurement is not a zero', () => {
    const [response, , rate] = homeFigures({
        first_response_seconds: metric(0, 120),
        campaign_sent: metric(4, 0),
        campaign_read_rate: metric(0, 0),
    });
    assert.deepEqual([response!.noValue, response!.noPrevious], [true, false]);
    assert.equal(rate, undefined);
    const [, read] = homeFigures({
        campaign_sent: metric(4, 0),
        campaign_read_rate: metric(2500, 0),
    });
    assert.deepEqual([read!.noValue, read!.noPrevious], [false, true]);
});

test('firstResponseBetterIsDown', () => {
    const [f] = homeFigures({
        first_response_seconds: metric(60, 120),
    });
    assert.deepEqual(f, {
        key: 'firstResponse',
        value: 60,
        previous: 120,
        better: 'down',
        noValue: false,
        noPrevious: false,
    });
    const [i] = homeFigures({ inbound: metric(1, 0) });
    assert.equal(i!.better, 'up');
});

test('summaryPrefersRunningCampaign', () => {
    const o = overview({
        campaigns: {
            counts: { ...counts, running: 1 },
            queue: [],
            active: [
                campaign({
                    status: 'running',
                    total_recipients: 100,
                    counts: { recipients: 100, sent: 40, delivered: 24 },
                }),
            ],
        },
        pulse: { window_days: 7, ai_only: metric(212, 100) },
        conversations: conversations({
            unassigned: [waiter('b', 'Ali', ago(90))],
            unassigned_total: 1,
        }),
    });
    assert.equal(
        summaryClause(o, t, NOW)?.text,
        'overview.home.summary.campaign{"name":"New year","percent":64}',
    );
    // Only later tries are left: it is not sending any more.
    o.campaigns!.active[0]!.counts = {
        recipients: 100,
        sent: 60,
        delivered: 38,
        recipients_retry: 2,
    };
    assert.equal(
        summaryClause(o, t, NOW)?.text,
        'overview.home.summary.aiOnly{"count":212}',
    );
    // Without the campaign: what the AI did in the last 7 days.
    const noCampaign = { ...o, campaigns: undefined };
    assert.equal(
        summaryClause(noCampaign, t, NOW)?.text,
        'overview.home.summary.aiOnly{"count":212}',
    );
    // Without either: the customer who waits longest.
    const waiting = summaryClause({ ...noCampaign, pulse: undefined }, t, NOW);
    assert.equal(
        waiting?.text,
        `overview.home.summary.waiting${JSON.stringify({
            name: 'Ali',
            age: 'overview.home.age.hours{"count":1}',
        })}`,
    );
    assert.match(waiting?.href ?? '', /^\/inbox\?status=all&c=./);
});

test('summaryNullWhenNothing', () => {
    assert.equal(summaryClause(overview(), t, NOW), null);
    // A campaign that has not sent anything yet and an idle AI say nothing.
    assert.equal(
        summaryClause(
            overview({
                campaigns: {
                    counts,
                    queue: [],
                    active: [campaign({ status: 'running' })],
                },
                pulse: { window_days: 7, ai_only: metric(0, 5) },
            }),
            t,
            NOW,
        ),
        null,
    );
});

test('within a tone the oldest comes first and undated rows last', () => {
    const rows = homeRows(
        overview({
            conversations: conversations({
                waiting_reply: [waiter('b', 'Ali', ago(10))],
                waiting_reply_total: 1,
            }),
            alerts: alerts({ failed_jobs: 1 }),
            automations: {
                running: [],
                running_total: 0,
                failed: [
                    {
                        id: 'r1',
                        automation_id: 'a1',
                        automation_name: 'Welcome',
                        conversation_id: null,
                        status: 'failed',
                        at: ago(300),
                    },
                ],
                failed_total: 1,
            },
        }),
        ctx(),
        t,
        'en',
    );
    // The waiting row is built first; the older failed run still leads.
    assert.deepEqual(
        rows.map((r) => [r.kind, r.tone]),
        [
            ['runs', 'warning'],
            ['waiting', 'warning'],
            ['jobs', 'warning'],
        ],
    );
});

test('rows to pages the user may not open have no action', () => {
    const o = overview({
        alerts: alerts({
            ai_budget: {
                limit: '50',
                spent: '50.4567',
                month_start: '2026-12-01T00:00:00Z',
                exceeded: true,
            },
            events: [
                {
                    id: 'e1',
                    account_id: 'acc',
                    account_name: 'Shop',
                    phone_number_id: null,
                    display_phone_number: null,
                    kind: 'template_change',
                    template: 'welcome',
                    status: 'REJECTED',
                    occurred_at: ago(5),
                },
            ],
        }),
        automations: {
            running: [],
            running_total: 0,
            failed: [],
            failed_total: 2,
        },
    });
    const pick = (rows: ReturnType<typeof homeRows>) =>
        new Map(rows.map((r) => [r.kind, r]));
    const open = pick(homeRows(o, ctx(), t, 'en'));
    const closed = pick(
        homeRows(
            o,
            ctx({
                can: {
                    channels: false,
                    aiUsage: false,
                    automations: false,
                    templates: false,
                },
            }),
            t,
            'en',
        ),
    );
    for (const [kind, href] of [
        ['budget', '/settings/ai/usage'],
        ['runs', '/automations'],
        ['template', '/templates'],
    ] as const) {
        assert.equal(open.get(kind)?.href, href, kind);
        assert.ok(open.get(kind)?.action, kind);
        const row = closed.get(kind)!;
        assert.equal(row.href, undefined, kind);
        assert.equal(row.action, undefined, kind);
        assert.equal(row.tone, open.get(kind)!.tone, kind);
        assert.equal(row.title, open.get(kind)!.title, kind);
    }
});

test('the budget row shows money and leaves out a missing limit', () => {
    const budget = (limit: string | null) =>
        homeRows(
            overview({
                alerts: alerts({
                    ai_budget: {
                        limit,
                        spent: '50.4567',
                        month_start: '2026-12-01T00:00:00Z',
                        exceeded: true,
                    },
                }),
            }),
            ctx(),
            t,
            'en',
        )[0]!.title;
    assert.equal(
        budget('50'),
        'overview.home.rows.budget{"spent":"$50.46","limit":"$50.00"}',
    );
    assert.equal(
        budget(null),
        'overview.home.rows.budgetNoLimit{"spent":"$50.46"}',
    );
});

test('figures read as a signed change, coloured by the good direction', () => {
    const n = createNumbers('en');
    const dur = (s: number) => `${s}s`;
    const up = figureView(
        { key: 'inbound', value: 120, previous: 100, better: 'up' },
        t,
        n,
        dur,
    );
    assert.deepEqual(up, {
        value: '120',
        change: '+20%',
        tone: 'good',
        direction: 'up',
    });
    // A shorter first response is good news, shown as faster.
    const faster = figureView(
        { key: 'firstResponse', value: 60, previous: 120, better: 'down' },
        t,
        n,
        dur,
    );
    assert.equal(faster.value, '60s');
    assert.equal(faster.tone, 'good');
    assert.equal(faster.direction, 'down');
    assert.match(faster.change!, /^overview\.home\.figures\.faster/);
    assert.match(faster.change!, /"percent":"50%"/);
    // Nothing the week before: no change to show.
    const fresh = figureView(
        { key: 'closed', value: 4, previous: 0, better: 'up' },
        t,
        n,
        dur,
    );
    assert.equal(fresh.change, undefined);
    assert.equal(fresh.tone, 'good');
    // Read rate in basis points: a percentage, its change in points.
    const rate = figureView(
        { key: 'readRate', value: 6400, previous: 6700, better: 'up' },
        t,
        n,
        dur,
    );
    assert.equal(rate.value, '64%');
    assert.equal(rate.tone, 'bad');
    assert.match(rate.change!, /"points":"−3"/);
    const same = figureView(
        { key: 'inbound', value: 10, previous: 10, better: 'up' },
        t,
        n,
        dur,
    );
    assert.equal(same.tone, 'neutral');
    assert.match(same.change!, /figures\.same/);
});
