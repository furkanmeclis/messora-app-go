import { test } from 'node:test';
import assert from 'node:assert/strict';
import { senderOf } from './sender.ts';

const me = 'u1';
const of = (m: Partial<Parameters<typeof senderOf>[0]>) =>
    senderOf({ source: 'panel', sent_by: 'user', ...m }, me);

test('people are named, and I am "you"', () => {
    assert.deepEqual(of({ author: { id: 'u1', name: 'Lena' } }), {
        kind: 'me',
    });
    assert.deepEqual(of({ author: { id: 'u2', name: 'Mert' } }), {
        kind: 'person',
        name: 'Mert',
    });
    assert.deepEqual(of({}), { kind: 'team' });
});

test('what sent itself says so', () => {
    const kind = (m: Parameters<typeof of>[0]) => of(m).kind;
    assert.equal(kind({ source: 'automation', sent_by: null }), 'automation');
    assert.equal(kind({ source: 'campaign', sent_by: null }), 'campaign');
    assert.equal(kind({ source: 'ai', sent_by: 'ai' }), 'ai');
    // An AI draft a person sent as it was.
    assert.equal(kind({ source: 'panel', sent_by: 'ai' }), 'ai');
    assert.equal(kind({ source: 'phone', sent_by: 'phone' }), 'phone');
    assert.equal(kind({ source: 'history', sent_by: 'phone' }), 'phone');
    assert.equal(kind({ source: 'api', sent_by: 'api_key' }), 'api');
});
