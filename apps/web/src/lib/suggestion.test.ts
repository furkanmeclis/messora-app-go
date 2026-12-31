import assert from 'node:assert/strict';
import { test } from 'node:test';
import { maySuggest, putAway } from './suggestion.ts';

const DAY = 24 * 60 * 60 * 1000;
function storage() {
    const kept = new Map<string, string>();
    return {
        getItem: (k: string) => kept.get(k) ?? null,
        setItem: (k: string, v: string) => void kept.set(k, v),
    };
}

test('put away, a suggestion stays away for 90 days, for that member', () => {
    const s = storage();
    const now = Date.UTC(2027, 0, 1);
    assert.equal(maySuggest(s, 'clickfix', 'u1', now), true);
    putAway(s, 'clickfix', 'u1', now);
    assert.equal(maySuggest(s, 'clickfix', 'u1', now + 89 * DAY), false);
    assert.equal(maySuggest(s, 'clickfix', 'u1', now + 90 * DAY), true);
    assert.equal(maySuggest(s, 'clickfix', 'u2', now), true);
});

test('without a storage nothing is suggested', () => {
    const blocked = {
        getItem: () => {
            throw new Error('blocked');
        },
        setItem: () => {
            throw new Error('blocked');
        },
    };
    assert.equal(maySuggest(blocked, 'clickfix', 'u1', 0), false);
    assert.doesNotThrow(() => putAway(blocked, 'clickfix', 'u1', 0));
});
