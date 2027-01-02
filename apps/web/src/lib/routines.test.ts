import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    aboutCampaign,
    addedLines,
    cameBack,
    comparedWith,
    dayName,
    daysKey,
    firstName,
    goingOn,
    inOrder,
    itemKey,
    lengthOf,
    monthly,
    runReason,
    sinceYesterday,
    spanWords,
    splitComment,
    timesWith,
    unevenPeriods,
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

/** A summary that ends on a day of January at 08:00 and covers hours. */
function summary(day: number, hours: number, waiting: number | null) {
    const to = Date.UTC(2027, 0, day, 8);
    return {
        from: new Date(to - hours * 3_600_000).toISOString(),
        to: new Date(to).toISOString(),
        items:
            waiting === null
                ? []
                : [{ key: 'waiting', count: waiting, link: '/inbox' }],
        reasons: [],
        questions: [],
        comment: '',
    };
}

test('a figure is compared with the summaries before it', () => {
    const s = {
        ...summary(8, 24, 4),
        before: [summary(6, 24, 2), summary(7, 24, null)],
    };
    // What a summary does not name was 0.
    assert.deepEqual(comparedWith(s, 'waiting'), {
        counts: [2, 0, 4],
        change: 4,
    });
    assert.deepEqual(comparedWith(s, 'handovers'), {
        counts: [0, 0, 0],
        change: 0,
    });
    assert.equal(comparedWith(summary(8, 24, 4), 'waiting'), null);
});

test('only a daily summary is compared with yesterday', () => {
    const after = (last: ReturnType<typeof summary>) =>
        sinceYesterday({ ...summary(8, 24, 1), before: [last] });
    assert.ok(after(summary(7, 24, 1)));
    // The clocks changed.
    assert.ok(after(summary(7, 23, 1)));
    assert.ok(!after(summary(5, 24, 1)));
    assert.ok(!after(summary(7, 72, 1)));
    assert.ok(!sinceYesterday(summary(8, 24, 1)));
});

test('periods of another length are told', () => {
    const now = summary(8, 72, 1);
    assert.equal(unevenPeriods(now), null);
    const a = summary(4, 72, 1);
    const b = summary(5, 24, 1);
    assert.equal(unevenPeriods({ ...now, before: [a, b] }), 'last');
    assert.equal(unevenPeriods({ ...now, before: [b, a] }), 'older');
    assert.equal(unevenPeriods({ ...now, before: [a, a] }), null);
    assert.equal(spanWords(now, 'tr'), '3 gün');
    assert.equal(spanWords(b, 'en'), '24 hours');
});

test('a comment is its first sentence and what follows', () => {
    assert.deepEqual(
        splitComment('Gece sakindi. Önce iadelere bakın. Sonra?'),
        ['Gece sakindi.', 'Önce iadelere bakın. Sonra?'],
    );
    assert.deepEqual(splitComment(' Gece sakindi '), ['Gece sakindi', '']);
    assert.deepEqual(splitComment('ornek.com yavaştı! Bakın.'), [
        'ornek.com yavaştı!',
        'Bakın.',
    ]);
    assert.deepEqual(splitComment(''), ['', '']);
});

test('characters are counted as the server counts them', () => {
    assert.equal(lengthOf('Ağ 🙂'), 4);
});

test('a greeting calls people by their first name', () => {
    assert.equal(firstName('  Deniz Örnek '), 'Deniz');
    assert.equal(firstName(''), '');
});

test('a campaign that waits is told from other changes', () => {
    assert.ok(aboutCampaign('schedule_campaign'));
    assert.ok(aboutCampaign('create_campaign_draft'));
    assert.ok(!aboutCampaign('create_contact'));
    assert.ok(!aboutCampaign(undefined));
});
