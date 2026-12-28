import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    chanceNote,
    chanceText,
    comparePath,
    compareNotes,
    compareRequest,
    differenceValue,
    duration,
    figureRows,
    parseSelection,
    replyCurve,
    type CompareFormat,
    type Comparison,
    type Figures,
} from './compare.ts';
import {
    listParams,
    listPath,
    parseListFilter,
} from '../app/(panel)/campaigns/list-filter.ts';

const id = (n: number) => `019a8c2e-4f1b-7a21-9c3d-5e7a1000000${n}` as const;

const x = (key: string, vars?: Record<string, string | number>) =>
    vars ? `${key}(${Object.values(vars).join(',')})` : key;
const f: CompareFormat = {
    x,
    has: (key) => !key.endsWith('new'),
    number: String,
    percent: (v) => (v == null ? '—' : `${Math.round(v * 1000) / 10}%`),
    amount: (v, c) => (v == null ? '—' : `${v} ${c}`),
    date: (d) => d,
    time: (h) => h,
};

function figures(over: Partial<Figures> = {}): Figures {
    return {
        audience: 100,
        blocked: 0,
        cancelled: 0,
        pending: 0,
        retrying: 0,
        unknown: 0,
        sent: 100,
        delivered: 100,
        read: 50,
        replied: 10,
        positive: 0,
        negative: 0,
        neutral: 0,
        opted_out: 0,
        tapped: 0,
        failed: 0,
        rates: [{ key: 'reply', count: 10, of: 100, value: 0.1 }],
        failures: [],
        buttons: [],
        costs: [],
        unpriced: 0,
        read_minutes: null,
        reply_minutes: null,
        reply_hours: [],
        untimed: 0,
        ...over,
    } as Figures;
}

function comparison(over: Partial<Comparison> = {}): Comparison {
    const column = (n: number, name: string, v: Figures) => ({
        id: id(n),
        name,
        color: 'blue',
        group: '',
        campaign_ids: [],
        waiting_ids: [],
        figures: v,
    });
    return {
        kind: 'labels',
        window_hours: 24,
        timezone: 'UTC',
        generated_at: '2026-01-01T00:00:00Z',
        from: null,
        to: null,
        within: [],
        columns: [column(1, 'A', figures()), column(2, 'B', figures())],
        campaigns: [],
        chances: [],
        differences: [],
        people: 0,
        in_several: 0,
        shared_ids: [],
        left_out: 0,
        ...over,
    } as Comparison;
}

test('a selection survives the address', () => {
    for (const s of [
        {
            kind: 'labels',
            ids: [id(1), id(2)],
            within: [id(3)],
            from: '2026-01-02',
            to: '2026-02-03',
            window: 24,
        },
        {
            kind: 'campaigns',
            ids: [id(1)],
            within: [],
            from: '',
            to: '',
            window: 0,
        },
        {
            kind: 'campaigns',
            ids: [],
            within: [],
            from: '',
            to: '',
            window: 72,
        },
    ] as const) {
        const q = new URL(
            comparePath({ ...s, ids: [...s.ids], within: [...s.within] }),
            'http://x',
        );
        assert.deepEqual(parseSelection(Object.fromEntries(q.searchParams)), s);
    }
});

test('a broken address chooses nothing wrong', () => {
    const s = parseSelection({
        labels: `x,${id(1)},${id(1)}`,
        from: 'yesterday',
        window: '5',
    });
    assert.deepEqual(s.ids, [id(1)]);
    assert.equal(s.from, '');
    assert.equal(s.window, 72);
    const many = Array.from(
        { length: 12 },
        (_, i) => `019a8c2e-4f1b-7a21-9c3d-5e7a100000${10 + i}`,
    );
    assert.equal(parseSelection({ campaigns: many.join(',') }).ids.length, 8);
});

test('the last day counts whole, at the member’s midnight', () => {
    const r = compareRequest(
        {
            kind: 'labels',
            ids: [id(1)],
            within: [],
            from: '2026-02-28',
            to: '2026-02-28',
            window: 24,
        },
        (local) => new Date(`${local}:00+03:00`),
    );
    assert.deepEqual(r, {
        label_ids: [id(1)],
        from: '2026-02-27T21:00:00.000Z',
        to: '2026-02-28T21:00:00.000Z',
        window_hours: 24,
    });
});

test('rates show their count and base; empty rows are left out', () => {
    const rows = figureRows(
        [
            figures(),
            figures({
                rates: [{ key: 'reply', count: 5, of: 100, value: 0.05 }],
                retrying: 3,
            }),
        ],
        f,
    );
    const reply = rows.find((r) => r.id === 'replied')!;
    assert.deepEqual(reply.cells[0], { main: '10%', sub: '10 / 100' });
    assert.deepEqual(reply.shares, [1, 0.5]);
    assert.ok(rows.some((r) => r.id === 'retrying'));
    assert.ok(!rows.some((r) => r.id === 'tapped'));
});

test('currencies are never added up', () => {
    const cost = (currency: string, amount: string) =>
        ({ currency, amount, per_reply: 0.1 }) as Figures['costs'][number];
    const rows = figureRows(
        [
            figures({ costs: [cost('USD', '5'), cost('TRY', '70')] }),
            figures({ costs: [cost('USD', '6')] }),
        ],
        f,
    );
    assert.deepEqual(
        rows.find((r) => r.id === 'cost-TRY')!.cells.map((c) => c.main),
        ['70 TRY', '—'],
    );
    assert.deepEqual(
        rows.find((r) => r.id === 'cost-USD')!.cells.map((c) => c.main),
        ['5 USD', '6 USD'],
    );
});

test('what is said about chance', () => {
    const c = (verdict: string, leader?: string) =>
        comparison({
            chances: [{ metric: 'reply', verdict, leader, several: false }],
        } as Partial<Comparison>);
    assert.equal(
        chanceText(c('likely', id(2)), 'reply', x),
        'chance_likely(B)',
    );
    assert.equal(chanceText(c('maybe'), 'reply', x), 'chance_maybe_none');
    assert.equal(chanceText(c('chance'), 'reply', x), 'chance_chance');
    assert.equal(
        chanceText(c('few_campaigns', id(2)), 'reply', x),
        'chance_few_campaigns',
    );
    // Silent with small samples, and never a claim it does not know.
    assert.equal(chanceText(c('too_few'), 'reply', x), '');
    assert.equal(chanceText(c('chance'), 'read', x), '');
    assert.equal(
        chanceText(c('a_new_one', id(2)), 'reply', x),
        'chance_chance',
    );
    assert.equal(chanceNote(c('too_few'), x), 'chance_too_few');
    assert.equal(chanceNote(c('shared'), x), 'chance_shared');
    assert.equal(chanceNote(c('likely'), x), 'chance_note');
});

test('differences and lengths of time read well', () => {
    assert.equal(differenceValue('audience', 'group:A: B', f), 'a_group: A: B');
    assert.equal(differenceValue('category', 'new', f), 'new');
    assert.equal(differenceValue('weekday', '1', f), 'd1');
    assert.equal(duration(x, String, 59.4), 'u_min(59)');
    assert.equal(duration(x, String, 60), 'u_hour(1)');
    assert.equal(duration(x, String, 61), 'u_hour(1) u_min(1)');
    assert.equal(duration(x, String, 49 * 60), 'u_day(2) u_hour(1)');
    assert.equal(duration(x, String, null), '—');
});

test('the curve adds up and ends at the reply rate', () => {
    const c = comparison();
    c.columns[0]!.figures.reply_hours = [
        { hour: 0, count: 4 },
        { hour: 7, count: 6 },
    ];
    const points = replyCurve(c.columns);
    assert.equal(points.length, 9);
    assert.equal(points[0]![id(1)], 0);
    assert.equal(points[1]![id(1)], 0.04);
    assert.equal(points.at(-1)![id(1)], 0.1);
    assert.equal(points.at(-1)![id(2)], 0);
    assert.deepEqual(replyCurve([c.columns[1]!]), []);
});

test('the notes name what the numbers leave out', () => {
    const notes = compareNotes(
        comparison({ people: 90, in_several: 7, left_out: 1 }),
        f,
    );
    assert.ok(notes.includes('people(90,7)'));
    assert.ok(notes.includes('note_left_out(1)'));
    assert.ok(!notes.some((n) => n.startsWith('note_shared')));
});

test('the list’s label filter lives in the address', () => {
    const known = [id(1), id(2)];
    const all = parseListFilter(
        { labels: `${id(1)},${id(3)},${id(2)}`, match: 'all' },
        'completed',
        known,
    );
    assert.equal(
        listPath(all),
        `/campaigns?status=completed&labels=${id(1)},${id(2)}&match=all`,
    );
    assert.equal(
        new URLSearchParams(listParams(all, 'c')).get('label_ids'),
        `${id(1)},${id(2)}`,
    );
    const none = parseListFilter({ match: 'none' }, '', known);
    assert.equal(listPath(none), '/campaigns?match=none');
    assert.equal(
        new URLSearchParams(listParams(none)).get('label_match'),
        'none',
    );
    assert.equal(listPath(parseListFilter({}, '', known)), '/campaigns');
});
