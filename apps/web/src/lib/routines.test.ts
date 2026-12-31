import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    addedLines,
    cameBack,
    dayName,
    daysKey,
    goingOn,
    inOrder,
    itemKey,
    monthly,
    runReason,
    timesWith,
} from './routines.ts';

test('days in words, in every language', () => {
    assert.equal(dayName('mon', 'tr'), 'Pazartesi');
    assert.equal(dayName('sun', 'en'), 'Sunday');
    assert.equal(
        daysKey(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']),
        'routines.everyDay',
    );
    assert.equal(
        daysKey(['fri', 'mon', 'tue', 'wed', 'thu']),
        'routines.weekdays',
    );
    assert.equal(daysKey(['mon', 'sat']), null);
    assert.deepEqual(inOrder(['sat', 'mon']), ['mon', 'sat']);
});

test('a stored time between the quarters stays', () => {
    assert.equal(timesWith('09:00').length, 96);
    assert.ok(timesWith('09:07').includes('09:07'));
    assert.equal(timesWith('09:07')[37], '09:07');
});

test('credits of a month are about, and unknown stays unknown', () => {
    assert.equal(monthly(null, 5), null);
    assert.equal(monthly(2, 7), 61);
    assert.equal(monthly(0.05, 5), 1.1);
});

test('a run that did not work says why; a new code still says something', () => {
    assert.equal(runReason({ status: 'done' }), null);
    // A summary without a comment is a summary.
    assert.equal(runReason({ status: 'done', error_code: 'LOST' }), null);
    assert.equal(runReason({ status: 'missed' }), 'routines.why.missed');
    assert.equal(
        runReason({ status: 'skipped', error_code: 'AI_CREDITS_LOW' }),
        'routines.why.AI_CREDITS_LOW',
    );
    assert.equal(
        runReason({ status: 'failed', error_code: 'BRAND_NEW' }),
        'routines.why.other',
    );
    assert.ok(goingOn({ status: 'queued' }) && !goingOn({ status: 'done' }));
    assert.equal(itemKey('brand_new'), null);
});

test('every figure and reason has its words in the six languages', async () => {
    for (const l of ['tr', 'en', 'de', 'fr', 'es', 'it']) {
        const r = (await import(`../i18n/messages/${l}/routines.ts`)).default;
        assert.ok(itemKey('waiting') && r.items.waiting);
        for (const [k, v] of Object.entries({ ...r.items, ...r.why }))
            assert.ok(v, k);
    }
});

test('what a suggestion adds is marked, what it takes away is named', () => {
    assert.deepEqual(addedLines('A\nB', 'A\nB\n\nC'), {
        pieces: [
            { text: 'A\nB', added: false },
            { text: '\nC', added: true },
        ],
        removed: [],
    });
    const edited = addedLines('A\nB\nD', 'A\nC\nD');
    assert.deepEqual(
        edited.pieces.map((p) => p.added),
        [false, true, false],
    );
    assert.deepEqual(edited.removed, ['B']);
    assert.deepEqual(addedLines('', 'C'), {
        pieces: [{ text: 'C', added: true }],
        removed: [],
    });
});

test('a break is half an hour, and a first visit is none', () => {
    assert.ok(!cameBack(null, 1e12));
    assert.ok(!cameBack(1e12, 1e12 + 29 * 60_000));
    assert.ok(cameBack(1e12, 1e12 + 30 * 60_000));
});
