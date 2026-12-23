import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDue, windowLabel } from './sla.ts';

const now = new Date('2026-12-22T10:00:00Z');

test('formatDue warns inside 15 minutes', () => {
    assert.equal(formatDue('2026-12-22T10:10:00Z', now, 'en').tone, 'warn');
    assert.equal(formatDue('2026-12-22T10:15:00Z', now, 'en').tone, 'warn');
    assert.equal(formatDue('2026-12-22T11:00:00Z', now, 'en').tone, 'ok');
});

test('formatDue breaches past due', () => {
    const d = formatDue('2026-12-22T09:55:00Z', now, 'en');
    assert.equal(d.tone, 'breach');
    assert.match(d.label, /5 minutes ago/);
});

test('formatDue labels in the language', () => {
    assert.match(
        formatDue('2026-12-22T11:00:00Z', now, 'en').label,
        /in 1 hour/,
    );
    assert.match(
        formatDue('2026-12-22T13:00:00Z', now, 'tr').label,
        /3 saat sonra/,
    );
});

test('windowLabel with 2 hours left in tr and de', () => {
    assert.equal(
        windowLabel('2026-12-22T12:00:00Z', now, 'tr'),
        '2 saat sonra',
    );
    assert.equal(
        windowLabel('2026-12-22T12:00:00Z', now, 'de'),
        'in 2 Stunden',
    );
});

test('windowLabel is null for a closed window', () => {
    assert.equal(windowLabel('2026-12-22T09:00:00Z', now, 'tr'), null);
    assert.equal(windowLabel(null, now, 'tr'), null);
});
