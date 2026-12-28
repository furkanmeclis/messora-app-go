import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readOffered, withOffered } from './passkey-offer.ts';

test('the offer is remembered per person', () => {
    let seen = readOffered(null);
    assert.deepEqual(seen, []);
    seen = withOffered(seen, 'a');
    seen = withOffered(seen, 'b');
    assert.deepEqual(withOffered(seen, 'a'), ['b', 'a']);
    assert.deepEqual(readOffered(JSON.stringify(seen)), ['a', 'b']);
});

test('malformed or endless storage does not break it', () => {
    assert.deepEqual(readOffered('{"a":1}'), []);
    assert.deepEqual(readOffered('nonsense'), []);
    assert.deepEqual(readOffered('[1,"a",null]'), ['a']);
    const many = Array.from({ length: 40 }, (_, i) => `u${i}`);
    assert.equal(withOffered(many, 'x').length, 20);
});
