import assert from 'node:assert/strict';
import { test } from 'node:test';
import { companySignals, companyTab } from './company.ts';

const now = Date.parse('2026-12-04T10:00:00Z');
const tenant = {
    subscription_status: 'active' as const,
    trial_ends_at: null,
    owners: [{ id: 'o', name: 'Owner', email: 'o@example.com' }],
    created_at: '2026-01-01T00:00:00Z',
};
const number = {
    id: 'n',
    number: '+90 212 555 00 00',
    verified_name: 'Example',
    quality: 'GREEN',
    messaging_limit: 'TIER_1K',
    meta_status: 'CONNECTED',
    default: true,
    notification_only: false,
};
const account = {
    id: 'a',
    name: 'Example',
    waba_id: '1',
    status: 'active' as const,
    connection_method: 'own_app' as const,
    numbers: [number],
};
const insight = {
    accounts: [account],
    webhooks: [],
    last_message_on: '2026-12-03',
};
const kinds = (i: Partial<Parameters<typeof companySignals>[0]>) =>
    companySignals(
        {
            tenant,
            insight,
            plan: null,
            proformas: [],
            openTickets: 0,
            ...i,
        },
        now,
    ).map((s) => s.kind);

test('a company without problems has no signals', () => {
    assert.deepEqual(kinds({}), []);
});

test('the most urgent signals come first', () => {
    assert.deepEqual(
        kinds({
            tenant: { ...tenant, subscription_status: 'past_due', owners: [] },
            insight: {
                ...insight,
                accounts: [
                    {
                        ...account,
                        token_warning: 'expires_soon',
                        numbers: [
                            {
                                ...number,
                                quality: 'RED',
                                meta_status: 'RESTRICTED',
                            },
                        ],
                    },
                ],
            },
            proformas: [
                { status: 'open', due_at: '2026-12-01T00:00:00Z' },
                { status: 'open', due_at: '2026-12-20T00:00:00Z' },
                { status: 'paid', due_at: '2026-12-01T00:00:00Z' },
            ],
            openTickets: 2,
        }),
        [
            'past_due',
            'overdue_proforma',
            'number_restricted',
            'quality_red',
            'no_owner',
            'token_warning',
            'open_tickets',
        ],
    );
});

test('a trial is named in its last week and after its end', () => {
    const trial = (trial_ends_at: string) =>
        kinds({
            tenant: { ...tenant, subscription_status: 'trial', trial_ends_at },
        });
    assert.deepEqual(trial('2026-12-30T00:00:00Z'), []);
    assert.deepEqual(trial('2026-12-06T00:00:00Z'), ['trial_ending']);
    assert.deepEqual(trial('2026-12-01T00:00:00Z'), ['trial_ended']);
});

test('a company without a number or without messages for long', () => {
    assert.deepEqual(kinds({ insight: { ...insight, accounts: [] } }), [
        'no_number',
    ]);
    assert.deepEqual(
        kinds({ insight: { ...insight, last_message_on: '2026-11-01' } }),
        ['quiet'],
    );
    // What could not be read says nothing.
    assert.deepEqual(kinds({ insight: null }), []);
});

test('an unknown section is the summary', () => {
    assert.equal(companyTab('billing'), 'billing');
    assert.equal(companyTab('x'), 'overview');
    assert.equal(companyTab(undefined), 'overview');
});
