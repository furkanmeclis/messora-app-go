import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchMentions, mentionQuery } from './mentions.ts';

const people = [{ name: 'Ayşe Demir' }, { name: 'İpek Işık' }, { name: 'Can' }];

test('"@" after a space offers colleagues, an e-mail address does not', () => {
    assert.deepEqual(mentionQuery('Bak @ay', 7), { query: 'ay', start: 4 });
    assert.deepEqual(mentionQuery('@', 1), { query: '', start: 0 });
    assert.equal(mentionQuery('ada@example', 11), null);
    assert.equal(mentionQuery('Bak @Can sonra bak', 18), null);
});

test('names match by any word, without accents', () => {
    const names = (q: string) => matchMentions(people, q).map((p) => p.name);
    assert.deepEqual(names('ayse'), ['Ayşe Demir']);
    assert.deepEqual(names('isik'), ['İpek Işık']);
    assert.equal(names('').length, 3);
});
