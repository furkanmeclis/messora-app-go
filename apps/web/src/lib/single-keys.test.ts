import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTypedText, TYPING_MS } from './single-keys.ts';

test('a key right after another character is text', () => {
    assert.equal(isTypedText({ key: 'k', at: 1000 }, 'a', 1120), true);
    assert.equal(isTypedText({ key: ' ', at: 1000 }, 'e', 1299), true);
});

test('a key on its own is a shortcut', () => {
    assert.equal(isTypedText(null, 'a', 1000), false);
    assert.equal(isTypedText({ key: 'k', at: 0 }, 'a', TYPING_MS), false);
});

test('the same key again keeps moving through a list', () => {
    assert.equal(isTypedText({ key: 'j', at: 1000 }, 'j', 1050), false);
});
