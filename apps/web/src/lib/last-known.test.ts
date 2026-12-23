import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LastKnown } from './last-known.ts';

test('a value is fresh for its time and known afterwards', () => {
    const c = new LastKnown<string>('t1');
    c.set('a', 'logo-1', 10, 1_000);
    assert.equal(c.fresh('a', 1_005), 'logo-1');
    assert.equal(c.fresh('a', 1_010), undefined);
    assert.equal(c.known('a'), 'logo-1');
});

test('another copy of the module sees the same entries', () => {
    const route = new LastKnown<string>('t2');
    const page = new LastKnown<string>('t2');
    page.set('a', 'no logo', 60_000);
    route.expire();
    assert.equal(page.fresh('a'), undefined);
    assert.equal(page.known('a'), 'no logo');
});

test('the oldest entry makes room', () => {
    const c = new LastKnown<number>('t3', 2);
    c.set('a', 1, 60_000);
    c.set('b', 2, 60_000);
    c.set('a', 3, 60_000);
    c.set('c', 4, 60_000);
    assert.equal(c.known('b'), undefined);
    assert.equal(c.known('a'), 3);
    assert.equal(c.known('c'), 4);
});
