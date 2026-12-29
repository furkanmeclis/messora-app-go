import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    checkEndpointUrl,
    deliveryInFlight,
    eventKey,
    examplePayload,
    excerpt,
    groupEvents,
    groupOf,
    hasExample,
    isPartnerEvent,
    isPrivateHost,
    matchesQuery,
    PARTNER_EVENT_TYPES,
    splitEventTypes,
    selectionState,
    toggleAll,
} from './webhook-events.ts';

const CATALOGUE = [
    'message.received',
    'message.auto_reply',
    'message.status',
    'conversation.assigned',
    'conversation.closed',
    'conversation.reopened',
    'campaign.scheduled',
    'campaign.unscheduled',
    'campaign.started',
    'campaign.completed',
    'campaign.failed',
    'campaign.cancelled',
    'contact.created',
    'contact.updated',
    'contact.opted_out',
    'contact.opted_in',
    'template.status',
].map((type) => ({ type, description: `about ${type}` }));

test('every catalogue event has a group and an example', () => {
    for (const e of CATALOGUE) {
        assert.notEqual(groupOf(e.type), 'other', e.type);
        assert.ok(hasExample(e.type), e.type);
        const p = examplePayload(e.type);
        assert.equal(p.type, e.type);
        assert.equal(p.version, 1);
        assert.ok(p.data && typeof p.data === 'object');
    }
    assert.equal(groupOf('invoice.paid'), 'other');
    assert.deepEqual(examplePayload('invoice.paid').data, {});
});

test('groups keep a fixed order and drop empty groups', () => {
    const g = groupEvents([
        { type: 'invoice.paid', description: '' },
        ...CATALOGUE,
    ]);
    assert.deepEqual(
        g.map((x) => x.group),
        [
            'messages',
            'conversations',
            'campaigns',
            'contacts',
            'templates',
            'other',
        ],
    );
    assert.equal(g[3]!.events.length, 4);
    const only = groupEvents(CATALOGUE, (e) => e.type.startsWith('campaign'));
    assert.deepEqual(
        only.map((x) => x.group),
        ['campaigns'],
    );
});

test('search ignores case and Turkish diacritics', () => {
    assert.ok(matchesQuery('KİŞİ', 'Yeni kişi oluşturuldu'));
    assert.ok(matchesQuery('kisi', 'Yeni kişi oluşturuldu'));
    assert.ok(matchesQuery('opted', 'contact.opted_out'));
    assert.ok(matchesQuery('  ', 'anything'));
    assert.ok(!matchesQuery('kampanya', 'contact.created', 'Kişi'));
});

test('tri-state selection and select all', () => {
    const types = ['a', 'b'];
    assert.equal(selectionState(new Set(), types), false);
    assert.equal(selectionState(new Set(['a']), types), 'indeterminate');
    assert.equal(selectionState(new Set(['a', 'b', 'c']), types), true);
    const on = toggleAll(new Set(['c']), types, true);
    assert.deepEqual([...on].sort(), ['a', 'b', 'c']);
    assert.deepEqual([...toggleAll(on, types, false)], ['c']);
});

test('event keys are valid i18n keys', () => {
    assert.equal(eventKey('contact.opted_out'), 'contact_opted_out');
});

test('private hosts', () => {
    for (const h of [
        'localhost',
        '127.0.0.1',
        '10.1.2.3',
        '172.16.0.1',
        '172.31.255.1',
        '192.168.1.10',
        '169.254.169.254',
        '[::1]',
        'fd12:3456::1',
        'printer.local',
        'host.docker.internal',
        'intranet',
    ])
        assert.ok(isPrivateHost(h), h);
    for (const h of ['example.com', '172.32.0.1', '8.8.8.8', '2001:db8::1'])
        assert.ok(!isPrivateHost(h), h);
});

test('endpoint URL checks', () => {
    assert.deepEqual(checkEndpointUrl(''), { ok: false, error: 'empty' });
    assert.deepEqual(checkEndpointUrl('nope'), {
        ok: false,
        error: 'invalid',
    });
    assert.deepEqual(checkEndpointUrl('ftp://x.com'), {
        ok: false,
        error: 'scheme',
    });
    assert.deepEqual(checkEndpointUrl('https://u:p@x.com/h'), {
        ok: false,
        error: 'credentials',
    });
    assert.deepEqual(checkEndpointUrl('https://crm.example.com/hooks'), {
        ok: true,
        insecure: false,
        private: false,
    });
    assert.deepEqual(
        checkEndpointUrl('http://host.docker.internal:9000/hooks'),
        { ok: true, insecure: true, private: true },
    );
});

test('delivery helpers', () => {
    assert.ok(deliveryInFlight('pending'));
    assert.ok(deliveryInFlight('delivering'));
    assert.ok(!deliveryInFlight('retrying'));
    assert.equal(excerpt(null), '');
    assert.equal(excerpt('abcdef', 3), 'abc…');
});

test('Partner API events form their own group with examples naming the customer', () => {
    for (const type of PARTNER_EVENT_TYPES) {
        assert.equal(groupOf(type), 'partner', type);
        assert.ok(isPartnerEvent(type), type);
        assert.ok(hasExample(type), type);
        const data = examplePayload(type).data as Record<string, unknown>;
        const customer = data.customer as Record<string, unknown>;
        assert.equal(customer.external_id, 'acc-1042', type);
    }
    // message.received stays a workspace event; message.sent is a partner one.
    assert.equal(groupOf('message.received'), 'messages');
    assert.deepEqual(
        splitEventTypes(['message.received', 'message.sent', 'reply.received']),
        {
            standard: ['message.received'],
            partner: ['message.sent', 'reply.received'],
        },
    );
    const groups = groupEvents([
        ...CATALOGUE,
        { type: 'credit.low', description: 'low' },
    ]).map((g) => g.group);
    assert.deepEqual(groups.slice(-1), ['partner']);
});
