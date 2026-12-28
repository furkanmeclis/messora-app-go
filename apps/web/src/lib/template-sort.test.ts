import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sortTemplates } from './template-sort.ts';

const at = (d: number) => `2026-12-${String(d).padStart(2, '0')}T10:00:00Z`;
const list = [
    { name: 'b', language: 'tr', newest_at: at(1), last_used_at: at(20) },
    { name: 'a', language: 'tr', newest_at: at(3) },
    { name: 'a', language: 'en', newest_at: at(9) },
    { name: 'c10', language: 'tr', newest_at: at(2), last_used_at: at(25) },
    { name: 'c9', language: 'tr', newest_at: at(2) },
];
const names = (sort: Parameters<typeof sortTemplates>[1]) =>
    sortTemplates(list, sort).map((x) => `${x.name}/${x.language}`);

test('templates are sorted by age, use or name', () => {
    assert.deepEqual(names('newest'), [
        'a/en',
        'a/tr',
        'c9/tr',
        'c10/tr',
        'b/tr',
    ]);
    assert.deepEqual(names('used'), [
        'c10/tr',
        'b/tr',
        'a/en',
        'a/tr',
        'c9/tr',
    ]);
    assert.deepEqual(names('name'), [
        'a/en',
        'a/tr',
        'b/tr',
        'c9/tr',
        'c10/tr',
    ]);
});

test('a server without the dates leaves an order by name', () => {
    const old = [
        { name: 'b', language: 'tr' },
        { name: 'a', language: 'tr' },
    ];
    assert.deepEqual(
        sortTemplates(old, 'newest').map((x) => x.name),
        ['a', 'b'],
    );
    assert.equal(old[0]!.name, 'b');
});
