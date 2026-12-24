import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initials } from './people.ts';

test('initials take the first and the last word', () => {
    assert.equal(initials('Ada Örnek'), 'AÖ');
    assert.equal(initials('  Jane  van der Sample '), 'JS');
    assert.equal(initials('mert'), 'M');
    assert.equal(initials(''), '?');
});
