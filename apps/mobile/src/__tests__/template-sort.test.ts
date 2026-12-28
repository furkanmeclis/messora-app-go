import { sortTemplates } from '@/features/templates/sort';

const at = (d: number) => `2026-12-${String(d).padStart(2, '0')}T10:00:00Z`;
const list = [
    { name: 'b', language: 'tr', newest_at: at(1), last_used_at: at(20) },
    { name: 'a', language: 'tr', newest_at: at(3) },
    { name: 'a', language: 'en', newest_at: at(9) },
    { name: 'c10', language: 'tr', newest_at: at(2), last_used_at: at(25) },
    { name: 'c9', language: 'tr', newest_at: at(2) },
] as Parameters<typeof sortTemplates>[0];
const names = (sort: Parameters<typeof sortTemplates>[1]) =>
    sortTemplates(list, sort).map((x) => `${x.name}/${x.language}`);

// The same cases as the panel's template-sort.test.ts.
test('templates are sorted by age, use or name', () => {
    expect(names('newest')).toEqual([
        'a/en',
        'a/tr',
        'c9/tr',
        'c10/tr',
        'b/tr',
    ]);
    expect(names('used')).toEqual(['c10/tr', 'b/tr', 'a/en', 'a/tr', 'c9/tr']);
    expect(names('name')).toEqual(['a/en', 'a/tr', 'b/tr', 'c9/tr', 'c10/tr']);
});

test('a server without the dates leaves an order by name', () => {
    const old = [
        { name: 'b', language: 'tr' },
        { name: 'a', language: 'tr' },
    ] as Parameters<typeof sortTemplates>[0];
    for (const sort of ['newest', 'used'] as const)
        expect(sortTemplates(old, sort).map((x) => x.name)).toEqual(['a', 'b']);
});
