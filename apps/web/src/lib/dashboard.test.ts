import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    PRESETS,
    countDays,
    presetRange,
    previousRange,
    readPeriod,
    topSlices,
    trendPoints,
    writePeriod,
    type DashboardDay,
} from './dashboard.ts';

const today = '2026-03-05';

test('presets are whole days that end today or before', () => {
    assert.deepEqual(presetRange('7d', today), {
        from: '2026-02-27',
        to: today,
    });
    assert.deepEqual(presetRange('lastMonth', today), {
        from: '2026-02-01',
        to: '2026-02-28',
    });
    assert.deepEqual(presetRange('month', today), {
        from: '2026-03-01',
        to: today,
    });
    assert.equal(countDays(presetRange('90d', today)), 90);
});

test('the period before has the same number of days and ends the day before', () => {
    assert.deepEqual(previousRange({ from: '2026-02-27', to: today }), {
        from: '2026-02-20',
        to: '2026-02-26',
    });
});

test('the address keeps the period', () => {
    for (const preset of PRESETS) {
        const range = presetRange(preset, today);
        const q = writePeriod(new URLSearchParams('x=1'), {
            preset,
            range,
            compare: false,
        });
        assert.equal(q.get('x'), '1');
        assert.deepEqual(readPeriod(q, today), {
            ...range,
            preset,
            compare: false,
        });
    }
    const range = { from: '2026-01-10', to: '2026-01-20' };
    const q = writePeriod(new URLSearchParams(), {
        preset: null,
        range,
        compare: true,
    });
    assert.equal(q.toString(), 'from=2026-01-10&to=2026-01-20');
    assert.deepEqual(readPeriod(q, today), {
        ...range,
        preset: null,
        compare: true,
    });
});

test('a broken address reads as the last 7 days', () => {
    for (const q of [
        '',
        'period=century',
        'from=2026-02-31&to=2026-03-01',
        'from=2026-03-04&to=2026-03-01',
        'from=2020-01-01&to=2026-03-01',
        'from=2027-01-01&to=2027-01-02',
    ])
        assert.equal(readPeriod(new URLSearchParams(q), today).preset, '7d', q);
    assert.equal(
        readPeriod(new URLSearchParams('from=2026-03-01&to=2026-12-01'), today)
            .to,
        today,
    );
});

const day = (i: number): DashboardDay => ({
    date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
    inbound: 1,
    outbound: 2,
    previous_date: '2025-01-01',
    previous_inbound: 3,
    previous_outbound: 4,
});

test('a long range is drawn by the week and loses nothing', () => {
    const short = trendPoints(
        Array.from({ length: 7 }, (_, i) => day(i)),
        'inbound',
    );
    assert.equal(short.length, 7);
    const long = trendPoints(
        Array.from({ length: 90 }, (_, i) => day(i)),
        'outbound',
    );
    assert.equal(long.length, 13);
    assert.equal(
        long.reduce((n, p) => n + p.value, 0),
        180,
    );
    assert.deepEqual(
        [long[12]!.from, long[12]!.to],
        ['2026-03-26', '2026-03-31'],
    );
});

test('small parts of a whole fold into one', () => {
    const s = [5, 0, 9, 1, 2].map((value, i) => ({
        id: `${i}`,
        label: `${i}`,
        value,
    }));
    assert.deepEqual(
        topSlices(s, 2, 'Other').map((x) => [x.label, x.value]),
        [
            ['2', 9],
            ['0', 5],
            ['Other', 3],
        ],
    );
    assert.equal(topSlices(s, 4, 'Other').length, 4);
});
