import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    activityRows,
    axisLabels,
    axisTicks,
    defaultActivity,
    bucketLabel,
    outsideRange,
    stepRows,
} from './activity-series.ts';
import { prefsFor } from './format.ts';

const MIN = 60_000;
const zero = { sent: 0, delivered: 0, read: 0, replied: 0, failed: 0 };
const buckets = (from: string, step: number, n: number) =>
    Array.from({ length: n }, (_, i) => ({ at: Date.parse(from) + i * step }));
const iso = (xs: number[]) =>
    xs.map((x) => new Date(x).toISOString().slice(8, 16));

const series = {
    points: [
        { at: '2026-05-05T10:00:00Z', ...zero, sent: 5 },
        { at: '2026-05-05T10:05:00Z', ...zero },
        { at: '2026-05-05T10:10:00Z', ...zero, sent: 2, read: 1 },
    ],
    to: '2026-05-05T10:15:00Z',
    before: { ...zero, sent: 3 },
    total: { ...zero, sent: 12, read: 1 },
};

test('rows keep the empty buckets and end where the next one starts', () => {
    const rows = activityRows(series);
    assert.deepEqual(
        rows.map((r) => r.sent),
        [5, 0, 2],
    );
    assert.equal(rows[1]!.end, rows[2]!.at);
    assert.equal(rows[2]!.end, Date.parse(series.to));
});

test('cumulative rows start from what came before the range', () => {
    const rows = activityRows(series, true);
    assert.deepEqual(
        rows.map((r) => r.sent),
        [8, 8, 10],
    );
    assert.equal(series.before.sent, 3);
});

test('a step line covers the last bucket', () => {
    const rows = stepRows(activityRows(series));
    assert.equal(rows.length, 4);
    assert.equal(rows[3]!.at, Date.parse(series.to));
    assert.equal(rows[3]!.sent, 2);
    assert.deepEqual(stepRows([]), []);
});

test('says what is outside the range', () => {
    assert.deepEqual(outsideRange(series), { ...zero, sent: 5 });
});

test('axis ticks are round times on the workspace clock', () => {
    // 61 minutes from 10:07 in Kathmandu (+05:45).
    const m = buckets('2026-05-05T04:22:00Z', MIN, 61);
    assert.deepEqual(iso(axisTicks(m, 'Asia/Kathmandu', 7)), [
        '05T04:25',
        '05T04:35',
        '05T04:45',
        '05T04:55',
        '05T05:05',
        '05T05:15',
    ]);
    assert.ok(axisTicks(m, 'Asia/Kathmandu', 3).length <= 3);
});

test('axis ticks turn to days when hours are too many', () => {
    const h = buckets('2026-05-04T21:00:00Z', 60 * MIN, 240);
    assert.deepEqual(iso(axisTicks(h, 'Europe/Istanbul', 5)), [
        '04T21:00',
        '06T21:00',
        '08T21:00',
        '10T21:00',
        '12T21:00',
    ]);
    assert.equal(
        axisTicks(buckets('2026-05-05T10:00:00Z', MIN, 1), 'UTC', 6).length,
        1,
    );
});

test('the end of a first day gives its place to the next one', () => {
    // From 22:00 on 4 May: two hours, then three days.
    const h = buckets('2026-05-04T19:00:00Z', 60 * MIN, 74);
    assert.deepEqual(iso(axisTicks(h, 'Europe/Istanbul', 4)), [
        '04T21:00',
        '05T21:00',
        '06T21:00',
    ]);
});

test('the day is said once, not at every tick', () => {
    const prefs = prefsFor('Europe/Istanbul', 'en');
    const at = ['20:00', '20:30', '21:00', '21:30'].map((t) =>
        Date.parse(`2026-05-05T${t}:00Z`),
    );
    assert.deepEqual(
        [...axisLabels(at, false, prefs).values()],
        [
            { main: '23:00', day: '5 May' },
            { main: '23:30', day: null },
            { main: '00:00', day: '6 May' },
            { main: '00:30', day: null },
        ],
    );
    assert.deepEqual(
        [...axisLabels(at.slice(0, 1), true, prefs).values()],
        [{ main: '5 May', day: null }],
    );
});

test('a bucket is named by its start and end', () => {
    const prefs = prefsFor('Europe/Istanbul', 'en');
    const r = activityRows(series)[0]!;
    assert.equal(bucketLabel(r, false, prefs), '05.05.2026 13:00–13:05');
    assert.equal(bucketLabel(r, true, prefs), '05.05.2026');
});

test('a campaign sent within an hour opens with its first hour', () => {
    const range = (started_at: string | null, finished_at: string | null) =>
        defaultActivity({ started_at, finished_at }).range;
    const start = '2026-05-05T10:00:00Z';
    assert.equal(range(start, '2026-05-05T10:04:00Z'), 'first_hour');
    assert.equal(range(start, '2026-05-05T11:00:00Z'), 'first_hour');
    assert.equal(range(start, '2026-05-05T13:00:00Z'), 'first_day');
    assert.equal(range(start, null), 'first_day');
    assert.equal(range(null, null), 'first_day');
});
