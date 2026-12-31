import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    canAnswer,
    chartTable,
    EMPTY,
    formatValue,
    nextSort,
    recordHref,
    toggle,
    viewRows,
    type AssistantQuestion,
    type AssistantTable,
    type ViewFormat,
} from './assistant-view.ts';
import { createNumbers } from '../i18n/numbers.ts';
import { fold } from '../i18n/text.ts';

const n = createNumbers('tr');
const f: ViewFormat = {
    number: (v) => n.number(v),
    percent: (v) => n.percent(v),
    amount: (v, c) => n.amount(v, c),
    date: (iso, whole) => `${whole ? 'day' : 'date'} ${iso}`,
    dateTime: (iso) => `time ${iso}`,
    yes: 'Evet',
    no: 'Hayır',
    word: (v) => (v === 'APPROVED' ? 'Onaylı' : v),
};

test('values are written in the reader’s language', () => {
    assert.equal(formatValue(f, 1234.5, 'number'), '1.234,5');
    assert.equal(formatValue(f, 0.125, 'ratio'), '%12,5');
    assert.equal(formatValue(f, 1234.5, 'money', 'USD'), '1.234,5 USD');
    assert.equal(formatValue(f, '2026-12-01', 'date'), 'day 2026-12-01');
    assert.equal(
        formatValue(f, '2026-12-01T10:00:00Z', 'datetime'),
        'time 2026-12-01T10:00:00Z',
    );
    assert.equal(formatValue(f, 'yakında', 'date'), 'yakında');
    assert.equal(formatValue(f, 'APPROVED', 'status'), 'Onaylı');
    assert.equal(formatValue(f, 'APPROVED', 'text'), 'APPROVED');
    assert.equal(formatValue(f, true, 'boolean'), 'Evet');
    assert.equal(formatValue(f, null, 'number'), EMPTY);
    assert.equal(formatValue(f, 0, 'number'), '0');
});

const table: AssistantTable = {
    title: 'T',
    partial: false,
    columns: [
        { label: 'Ad', kind: 'text' },
        { label: 'Giden', kind: 'number' },
    ],
    rows: [
        { cells: ['Çınar', 9] },
        { cells: ['Işık', null] },
        { cells: ['Cem', 100] },
    ],
};
const collator = new Intl.Collator('tr');
const names = (q: string, sort: ReturnType<typeof nextSort>) =>
    viewRows(table, f, { q, sort, fold, compare: collator.compare }).map(
        (r) => r.cells[0],
    );

test('a table sorts by a column, with empty cells last', () => {
    assert.deepEqual(names('', { column: 0, desc: false }), [
        'Cem',
        'Çınar',
        'Işık',
    ]);
    assert.deepEqual(names('', { column: 1, desc: false }), [
        'Çınar',
        'Cem',
        'Işık',
    ]);
    assert.deepEqual(names('', { column: 1, desc: true }), [
        'Cem',
        'Çınar',
        'Işık',
    ]);
    let s = nextSort(null, 1);
    s = nextSort(s, 1);
    assert.deepEqual(s, { column: 1, desc: true });
    assert.equal(nextSort(s, 1), null);
});

test('a search finds what is shown, whatever the case', () => {
    assert.deepEqual(names('ÇINAR', null), ['Çınar']);
    assert.deepEqual(names('100', null), ['Cem']);
    assert.deepEqual(names('yok', null), []);
});

test('a chart reads as a table with the same numbers', () => {
    const t = chartTable(
        {
            type: 'bar',
            title: 'T',
            unit: 'money',
            currency: 'EUR',
            category_kind: 'text',
            categories: ['A', 'B'],
            series: [{ label: 'Tutar', values: [1, null] }],
            partial: true,
        },
        'Öğe',
    );
    assert.deepEqual(t.rows, [{ cells: ['A', 1] }, { cells: ['B', null] }]);
    assert.deepEqual(t.columns[1], {
        label: 'Tutar',
        kind: 'money',
        currency: 'EUR',
    });
    assert.equal(t.partial, true);
});

test('a row opens only pages of the panel', () => {
    assert.equal(recordHref('/contacts/1'), '/contacts/1');
    for (const bad of [
        '//evil.example',
        '/\\evil.example',
        'https://evil.example',
        'javascript:alert(1)',
        '',
        undefined,
    ])
        assert.equal(recordHref(bad), null);
});

test('one of a few, or any number of choices', () => {
    const q = (over: Partial<AssistantQuestion>): AssistantQuestion => ({
        kind: 'single',
        text: '?',
        options: [],
        allow_other: false,
        state: 'open',
        selected: [],
        ...over,
    });
    assert.deepEqual(toggle(q({}), ['1'], '2'), ['2']);
    const many = q({ kind: 'multiple' });
    assert.deepEqual(toggle(many, ['1'], '2'), ['1', '2']);
    assert.deepEqual(toggle(many, ['1', '2'], '1'), ['2']);
    assert.equal(canAnswer(q({}), [], 'x'), false);
    assert.equal(canAnswer(q({ allow_other: true }), [], ' x '), true);
    assert.equal(canAnswer(q({ allow_other: true }), [], '  '), false);
    assert.equal(canAnswer(q({}), ['1'], ''), true);
});
