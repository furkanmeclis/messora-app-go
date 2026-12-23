import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    STATUS_COMPONENTS,
    suggestIncident,
    suggestUpdate,
} from './incident-text.ts';

const incident = {
    kind: 'incident',
    status: 'investigating',
    impact: 'partial_outage',
} as const;

test('nothing is suggested before a service is chosen', () => {
    assert.deepEqual(suggestIncident({ ...incident, components: [] }), {
        title: { tr: '', en: '' },
        message: { tr: '', en: '' },
    });
});

test('an incident names its services, in the page order, and its impact', () => {
    const s = suggestIncident({ ...incident, components: ['email', 'api'] });
    assert.deepEqual(s.title, {
        tr: 'API, E-posta: kısmi kesinti',
        en: 'API, E-mail: partial outage',
    });
    assert.ok(s.message.en.startsWith('Affected services: API, E-mail. '));
    assert.ok(s.message.en.endsWith(suggestUpdate('investigating').en));
    assert.ok(s.message.tr.endsWith(suggestUpdate('investigating').tr));
});

test('maintenance has a title of its own', () => {
    const s = suggestIncident({
        kind: 'maintenance',
        status: 'scheduled',
        impact: 'maintenance',
        components: ['app'],
    });
    assert.deepEqual(s.title, {
        tr: 'Planlı bakım: Panel',
        en: 'Scheduled maintenance: Panel',
    });
});

test('every suggestion fits the API limits (title 200, text 2000)', () => {
    for (const status of [
        'investigating',
        'identified',
        'monitoring',
        'resolved',
    ] as const) {
        const s = suggestIncident({
            ...incident,
            status,
            components: STATUS_COMPONENTS,
        });
        for (const l of ['tr', 'en'] as const) {
            assert.ok(s.title[l].length <= 200);
            assert.ok(s.message[l].length <= 2000);
        }
    }
});
