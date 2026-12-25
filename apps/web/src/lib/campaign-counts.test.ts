import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    costState,
    pauseHint,
    rateParts,
    ratio,
    summarize,
    withQuietHours,
} from './campaign-counts.ts';

test('summarize counts consent-skipped messages as skipped and done', () => {
    const s = summarize(
        {
            recipients: 10,
            recipients_skipped: 2,
            skipped: 1,
            sent: 3,
            delivered: 1,
            pending: 1,
            deferred: 2,
        },
        10,
    );
    assert.equal(s.skipped, 3);
    assert.equal(s.deferred, 2);
    // Deferred messages are neither in flight nor done.
    assert.equal(s.inFlight, 1);
    assert.equal(s.done, 7);
    assert.equal(s.percent, 70);
});

test('summarize counts people cumulatively and keeps the bar exclusive', () => {
    const s = summarize(
        {
            recipients: 431,
            recipients_skipped: 32,
            sent: 19,
            delivered: 94,
            read: 239,
            failed: 47,
            a_sent: 394,
            a_delivered: 333,
            a_read: 239,
            a_failed: 47,
            a_replied: 58,
        },
        431,
    );
    assert.deepEqual(
        [s.sent, s.delivered, s.read, s.failed, s.replied],
        [394, 333, 239, 47, 58],
    );
    assert.equal(
        Object.values(s.bar).reduce((a, b) => a + b, 0),
        s.done,
    );
    assert.equal(s.done, 431);
    // Without the cumulative counters they follow from the states.
    const old = summarize({ sent: 1, delivered: 2, read: 3 }, 6);
    assert.deepEqual([old.sent, old.delivered, old.read], [6, 5, 3]);
});

test('people Meta withheld wait for another try, they did not fail', () => {
    const s = summarize(
        { recipients: 50, failed: 31, a_failed: 18, recipients_retry: 13 },
        50,
    );
    assert.deepEqual([s.failed, s.bar.failed, s.deferred], [18, 18, 13]);
});

test('a slow rate is told per minute or per hour', () => {
    const r = (v: number) => {
        const p = rateParts(v);
        return `${Number(p.value.toFixed(p.digits))} ${p.unit}`;
    };
    assert.equal(r(0), '0 ratePerSecond');
    assert.equal(r(64), '64 ratePerSecond');
    assert.equal(r(2.5), '2.5 ratePerSecond');
    // A cap of 0.05 is three per minute, never "0.1 per second".
    assert.equal(r(0.05), '3 ratePerMinute');
    assert.equal(r(0.005), '18 ratePerHour');
});

test('a cost without prices is unknown, never zero', () => {
    assert.equal(costState(0, 5), 'unknown');
    assert.equal(costState(3, 5), 'atLeast');
    assert.equal(costState(3, 0), 'exact');
    assert.equal(costState(0, 0), 'exact');
});

test('hours without messages fall to zero on the time axis', () => {
    const p = (hour: string, sent: number) => ({ hour, sent });
    const out = withQuietHours(
        [
            p('2026-12-24T09:00:00Z', 5),
            p('2026-12-24T10:00:00Z', 4),
            p('2026-12-24T12:00:00Z', 3),
            p('2026-12-26T12:00:00Z', 2),
        ],
        { sent: 0 },
    );
    assert.deepEqual(
        out.map((x) => [new Date(x.at).toISOString().slice(8, 13), x.sent]),
        [
            ['24T08', 0],
            ['24T09', 5],
            ['24T10', 4],
            ['24T11', 0],
            ['24T12', 3],
            ['24T13', 0],
            ['26T11', 0],
            ['26T12', 2],
        ],
    );
});

test('ratio has no value without a base', () => {
    assert.equal(ratio(1, 4), 0.25);
    assert.equal(ratio(0, 0), null);
});

test('summarize adds recipient and message cancellations', () => {
    const s = summarize({ recipients_cancelled: 2, cancelled: 1 }, 4);
    assert.equal(s.cancelled, 3);
    assert.equal(s.done, 3);
    assert.equal(s.recipients, 4);
});

test('summarize never reports more than everyone done', () => {
    const s = summarize({ recipients: 2, sent: 5 }, 0);
    assert.equal(s.done, 2);
    assert.equal(s.percent, 100);
    assert.equal(summarize({}, 0).percent, 0);
});

test('the contact limit hint shows for that pause only', () => {
    const others = [
        'manual',
        'messaging_limit',
        'quiet_hours',
        'spam_protection',
        'insufficient_credits',
        'something_new',
        null,
        undefined,
    ];
    for (const paused_reason of others)
        assert.equal(pauseHint({ paused_reason }), null, String(paused_reason));
    assert.equal(
        pauseHint({ paused_reason: 'contact_limit' }),
        'contactLimitHint',
    );
    const gone = 'channel_disconnected';
    assert.equal(pauseHint({ paused_reason: gone }), 'resumesAfterReconnect');
    assert.equal(
        pauseHint({ paused_reason: gone, resume_at: '2026-12-16T08:00:00Z' }),
        null,
    );
});
