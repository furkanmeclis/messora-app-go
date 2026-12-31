import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import {
    beginSend,
    endSend,
    isAnswered,
    unsentSnapshot,
    type Unsent,
} from './unsent.ts';

const kept = new Map<string, string>();
let blocked = false;
const usable = () => {
    if (blocked) throw new Error('storage is blocked');
};
Object.assign(globalThis, {
    window: {
        sessionStorage: {
            getItem: (k: string) => (usable(), kept.get(k) ?? null),
            setItem: (k: string, v: string) => (usable(), kept.set(k, v)),
            removeItem: (k: string) => (usable(), kept.delete(k)),
        },
    },
});

let n = 0;
const newKey = () => `key-${++n}`;
const unsent = (scope: string) =>
    JSON.parse(unsentSnapshot(scope) || '[]') as Unsent<{ body: string }>[];

beforeEach(() => {
    kept.clear();
    blocked = false;
    n = 0;
});

test('a retry of the same content has the key of the first attempt', () => {
    const first = beginSend('a', { body: 'Hello' }, newKey);
    endSend('a', first.key, false);
    assert.deepEqual(
        unsent('a').map((u) => u.content.body),
        ['Hello'],
    );
    const again = beginSend('a', { body: 'Hello' }, newKey);
    assert.equal(again.key, first.key);
    endSend('a', again.key, true);
    assert.deepEqual(unsent('a'), []);
});

test('confirmed, the same words are a new message', () => {
    const first = beginSend('b', { body: 'Hello' }, newKey);
    endSend('b', first.key, true);
    const next = beginSend('b', { body: 'Hello' }, newKey);
    assert.notEqual(next.key, first.key);
    endSend('b', next.key, true);
});

test('changed content is another message and hides no unsent one', () => {
    const first = beginSend('c', { body: 'Hello' }, newKey);
    endSend('c', first.key, false);
    const other = beginSend('c', { body: 'Hello there' }, newKey);
    assert.notEqual(other.key, first.key);
    endSend('c', other.key, true);
    assert.deepEqual(
        unsent('c').map((u) => u.key),
        [first.key],
    );
});

test('on its way is not unsent, but a closed page leaves it in the tab', () => {
    const e = beginSend('d', { body: 'Hello' }, newKey);
    assert.deepEqual(unsent('d'), []);
    assert.match(kept.get('unsent:d') ?? '', /Hello/);
    endSend('d', e.key, true);
    assert.equal(kept.size, 0);
});

test('an entry the server may have forgotten the key of is dropped', () => {
    kept.set(
        'unsent:e',
        JSON.stringify([
            { key: 'old', content: {}, at: Date.now() - 24 * 60 * 60 * 1000 },
        ]),
    );
    assert.equal(unsentSnapshot('e'), '');
});

test('without storage it works until the page is left', () => {
    blocked = true;
    const e = beginSend('f', { body: 'Hello' }, newKey);
    endSend('f', e.key, false);
    assert.equal(beginSend('f', { body: 'Hello' }, newKey).key, e.key);
    endSend('f', e.key, true);
});

test('only an answer about the message settles it', () => {
    assert.ok(isAnswered({ ok: true }));
    assert.ok(isAnswered({ ok: false, code: 'OUTSIDE_SERVICE_WINDOW' }));
    for (const code of ['NOT_DELIVERED', 'API_UNREACHABLE'])
        assert.ok(!isAnswered({ ok: false, code }));
});

test('what was seen meanwhile does not make it another message', () => {
    type Out = { body: string; seen?: string };
    const same = ({ body }: Out) => ({ body });
    const first = beginSend<Out>('g', { body: 'Hi', seen: '1' }, newKey, same);
    endSend('g', first.key, false);
    const again = beginSend<Out>('g', { body: 'Hi', seen: '2' }, newKey, same);
    assert.equal(again.key, first.key);
    // The server refuses the key with another body.
    assert.equal(again.content.seen, '1');
    endSend('g', again.key, true);
});
