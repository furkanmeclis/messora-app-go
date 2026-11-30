import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseWhatsApp, plainWhatsApp, safeHref } from './wa-format.ts';

test('bold, italic, strike and monospace', () => {
    assert.deepEqual(parseWhatsApp('Hi *Ali*, _soon_ ~old~ ```x = 1```'), [
        { kind: 'text', text: 'Hi ' },
        { kind: 'bold', children: [{ kind: 'text', text: 'Ali' }] },
        { kind: 'text', text: ', ' },
        { kind: 'italic', children: [{ kind: 'text', text: 'soon' }] },
        { kind: 'text', text: ' ' },
        { kind: 'strike', children: [{ kind: 'text', text: 'old' }] },
        { kind: 'text', text: ' ' },
        { kind: 'mono', text: 'x = 1' },
    ]);
});

test('inline code', () => {
    assert.deepEqual(parseWhatsApp('run `make test` now'), [
        { kind: 'text', text: 'run ' },
        { kind: 'code', text: 'make test' },
        { kind: 'text', text: ' now' },
    ]);
});

test('nested markers', () => {
    assert.deepEqual(parseWhatsApp('*_both_*'), [
        {
            kind: 'bold',
            children: [
                { kind: 'italic', children: [{ kind: 'text', text: 'both' }] },
            ],
        },
    ]);
});

test('markers inside words or around spaces stay plain', () => {
    for (const s of ['snake_case_name', '2 * 3 * 4', 'a* b*', 'x_y']) {
        assert.deepEqual(parseWhatsApp(s), [{ kind: 'text', text: s }], s);
    }
});

test('line breaks are kept in text', () => {
    assert.deepEqual(parseWhatsApp('one\n*two*\nthree'), [
        { kind: 'text', text: 'one\n' },
        { kind: 'bold', children: [{ kind: 'text', text: 'two' }] },
        { kind: 'text', text: '\nthree' },
    ]);
    // A marker does not span lines.
    assert.deepEqual(parseWhatsApp('*a\nb*'), [
        { kind: 'text', text: '*a\nb*' },
    ]);
});

test('links stop before trailing punctuation', () => {
    assert.deepEqual(parseWhatsApp('See https://example.com/a?b=1.'), [
        { kind: 'text', text: 'See ' },
        {
            kind: 'link',
            href: 'https://example.com/a?b=1',
            text: 'https://example.com/a?b=1',
        },
        { kind: 'text', text: '.' },
    ]);
});

test('variables survive formatting', () => {
    assert.deepEqual(parseWhatsApp('*{{1}}* is your code'), [
        { kind: 'bold', children: [{ kind: 'text', text: '{{1}}' }] },
        { kind: 'text', text: ' is your code' },
    ]);
});

test('plain text and safe links', () => {
    assert.equal(plainWhatsApp('*Sale* _today_ ~x~'), 'Sale today x');
    assert.equal(safeHref('https://a.example/x'), 'https://a.example/x');
    assert.equal(safeHref('javascript:alert(1)'), undefined);
    assert.equal(safeHref('not a url'), undefined);
    assert.equal(safeHref(undefined), undefined);
});
