import { test } from 'node:test';
import assert from 'node:assert/strict';
import { presetRange, resolvePeriod, trendPoints } from './admin-period.ts';

const TODAY = '2026-03-10';

test('the last 30 days and the 30 before, unless the address says more', () => {
    const p = resolvePeriod({}, TODAY);
    assert.deepEqual(
        [p.from, p.to, p.previousFrom, p.previousTo, p.days, p.preset],
        ['2026-02-09', TODAY, '2026-01-10', '2026-02-08', 30, '30d'],
    );
    assert.equal(p.compare, true);
    assert.equal(p.query, '?from=2026-02-09&to=2026-03-10');
    assert.equal(resolvePeriod({ compare: 'off' }, TODAY).compare, false);
});

test('presets', () => {
    const r = (p: Parameters<typeof presetRange>[0], today = TODAY) =>
        Object.values(presetRange(p, today)).join(' ');
    assert.equal(r('today'), '2026-03-10 2026-03-10');
    assert.equal(r('7d'), '2026-03-04 2026-03-10');
    assert.equal(r('month'), '2026-03-01 2026-03-10');
    assert.equal(r('last-month'), '2026-02-01 2026-02-28');
    assert.equal(r('last-month', '2026-01-05'), '2025-12-01 2025-12-31');
    assert.equal(r('year'), '2026-01-01 2026-03-10');
});

test('chosen days win; an impossible range is the default', () => {
    const p = resolvePeriod(
        { period: '7d', from: '2026-01-01', to: '2026-01-10' },
        TODAY,
    );
    assert.equal(p.preset, 'custom');
    assert.equal(p.previousFrom, '2025-12-22');
    // The future is cut off at today.
    assert.equal(
        resolvePeriod({ from: '2026-03-01', to: '2027-01-01' }, TODAY).to,
        TODAY,
    );
    for (const sp of [
        { from: '2026-02-10', to: '2026-02-01' },
        { from: '2026-02-30', to: '2026-03-01' },
        { from: '2020-01-01', to: '2026-01-01' },
        { from: 'x', to: 'y' },
        { period: 'forever' },
    ])
        assert.equal(resolvePeriod(sp, TODAY).preset, '30d');
});

test('chart points pair the days; a long period is added up per week', () => {
    const days = (n: number, v: number) =>
        Array.from({ length: n }, (_, i) => ({ date: `d${i}`, v }));
    const short = trendPoints(days(3, 2), days(3, 1), (d) => d.v);
    assert.equal(short.weekly, false);
    assert.deepEqual(short.points[1], {
        date: 'd1',
        value: 2,
        previousDate: 'd1',
        previous: 1,
    });
    const long = trendPoints(days(130, 2), days(130, 1), (d) => d.v);
    assert.equal(long.weekly, true);
    assert.equal(long.points.length, 19);
    assert.equal(long.points[0]!.value, 14);
    assert.equal(
        long.points.reduce((n, p) => n + p.value, 0),
        260,
    );
});
