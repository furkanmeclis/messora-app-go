import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acquisitionRange, dayOf, inDayRange } from './admin-days.ts';

test('dayOf: the Istanbul day, not the UTC day', () => {
    assert.equal(dayOf('2026-12-21T21:30:00Z'), '2026-12-22');
    assert.equal(dayOf('2026-12-21T20:59:59Z'), '2026-12-21');
    assert.equal(dayOf('2026-12-21T21:00:00Z'), '2026-12-22');
    assert.equal(dayOf('2026-12-21T21:30:00Z', 'UTC'), '2026-12-21');
    assert.equal(dayOf('not a date'), '');
});

test('inDayRange: midnight boundary in Istanbul', () => {
    // 00:30 on 22 Dec in Istanbul.
    const late = '2026-12-21T21:30:00Z';
    assert.equal(inDayRange(late, '2026-12-22', '2026-12-22'), true);
    assert.equal(inDayRange(late, undefined, '2026-12-21'), false);
    assert.equal(inDayRange(late, '2026-12-23', undefined), false);
    // 23:59 on 21 Dec in Istanbul.
    const early = '2026-12-21T20:59:00Z';
    assert.equal(inDayRange(early, undefined, '2026-12-21'), true);
    assert.equal(inDayRange(early, '2026-12-22', undefined), false);
});

test('inDayRange: empty or malformed bounds are ignored', () => {
    assert.equal(inDayRange('2026-12-21T10:00:00Z', '', ''), true);
    assert.equal(inDayRange('2026-12-21T10:00:00Z', 'x', '2026/12/01'), true);
    assert.equal(inDayRange('bad', undefined, undefined), false);
});

test('acquisitionRange keeps a valid range', () => {
    assert.deepEqual(
        acquisitionRange('2026-12-01', '2026-12-10', '2026-12-22'),
        {
            from: '2026-12-01',
            to: '2026-12-10',
            invalid: false,
        },
    );
    assert.deepEqual(acquisitionRange(undefined, undefined, '2026-12-22'), {
        to: undefined,
        invalid: false,
    });
});

test('acquisitionRange drops a start after the end or today', () => {
    assert.deepEqual(acquisitionRange('2027-01-05', undefined, '2026-12-22'), {
        to: undefined,
        invalid: true,
    });
    assert.deepEqual(
        acquisitionRange('2026-12-10', '2026-12-01', '2026-12-22'),
        {
            to: '2026-12-01',
            invalid: true,
        },
    );
});

test('acquisitionRange drops a range longer than two years', () => {
    assert.equal(
        acquisitionRange('2024-01-01', '2026-12-22', '2026-12-22').invalid,
        true,
    );
    assert.equal(
        acquisitionRange('2025-01-01', '2026-12-22', '2026-12-22').invalid,
        false,
    );
});

test('acquisitionRange ignores malformed dates', () => {
    assert.deepEqual(acquisitionRange('nope', '2026-13', '2026-12-22'), {
        to: undefined,
        invalid: false,
    });
});
