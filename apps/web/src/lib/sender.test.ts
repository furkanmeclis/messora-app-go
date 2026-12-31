import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Translate } from '../i18n/translate.ts';
import { authorName, senderName, senderOf } from './sender.ts';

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

test('a message of a connected system names its writer there', () => {
    const author = {
        system: 'clickfix',
        kind: 'agent',
        id: '7',
        name: 'Ali',
    } as const;
    const s = of({
        source: 'api',
        sent_by: 'api_key',
        connection_author: author,
    });
    assert.deepEqual(s, { kind: 'connected', author });
    const t = ((k: string) => k) as unknown as Translate;
    assert.equal(senderName(t, s), 'ClickFix · Ali');
});

test('a writer is named with the system it was written in', () => {
    const t = ((k: string) => k) as unknown as Translate;
    const of = (
        system: 'messora' | 'clickfix' | 'phone',
        kind: 'agent' | 'ai' | 'automation',
        name = '',
    ) => authorName(t, { system, kind, name, id: null });
    assert.equal(of('clickfix', 'agent', 'Ali'), 'ClickFix · Ali');
    assert.equal(of('clickfix', 'agent'), 'ClickFix');
    assert.equal(of('clickfix', 'ai', 'Bot'), 'ClickFix · clickfix.authors.ai');
    assert.equal(of('messora', 'agent', 'Ayşe'), 'Ayşe');
    assert.equal(of('messora', 'agent'), 'Messora');
    assert.equal(of('messora', 'automation', 'CRM'), 'CRM');
    assert.equal(of('phone', 'agent'), 'clickfix.authors.phone');
});
