import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pressedKey } from './pressed-key.ts';

test('names the key in lower case', () => {
    assert.equal(pressedKey({ key: 'K' }), 'k');
    assert.equal(pressedKey({ key: 'Enter' }), 'enter');
});

test('an event without a key has no name', () => {
    assert.equal(pressedKey({}), '');
});
