import {
    activityRows,
    axisTicks,
    defaultActivity,
    intervalChoices,
    outsideRange,
    rowLabel,
    type ActivityCounts,
} from '@/features/analytics/activity';

const counts = (sent = 0, read = 0): ActivityCounts => ({
    sent,
    delivered: 0,
    read,
    replied: 0,
    failed: 0,
});
const buckets = (start: string, minutes: number, n: number) =>
    Array.from({ length: n }, (_, i) => ({
        at: Date.parse(start) + i * minutes * 60_000,
    }));
const series = {
    points: [
        { at: '2026-05-05T10:00:00Z', ...counts(5) },
        { at: '2026-05-05T10:05:00Z', ...counts() },
        { at: '2026-05-05T10:10:00Z', ...counts(2, 1) },
    ],
    to: '2026-05-05T10:15:00Z',
    before: counts(3),
    total: counts(10, 4),
};

test('rows keep the empty intervals; cumulative ones start from before', () => {
    expect(activityRows(series).map((r) => r.sent)).toEqual([5, 0, 2]);
    expect(activityRows(series, true).map((r) => r.sent)).toEqual([8, 8, 10]);
    expect(activityRows(series)[2]!.end).toBe(Date.parse(series.to));
    expect(outsideRange(series)).toEqual(counts(3, 3));
});

test('a campaign sent within an hour opens with its first hour', () => {
    const range = (started_at?: string, finished_at: string | null = null) =>
        defaultActivity({ started_at, finished_at }).range;
    const start = '2026-05-05T10:00:00Z';
    expect(range(start, '2026-05-05T10:04:00Z')).toBe('first_hour');
    expect(range(start, '2026-05-05T13:00:00Z')).toBe('first_day');
    expect(range(start)).toBe('first_day');
    expect(defaultActivity(undefined).range).toBe('first_day');
});

test('offers only intervals with room for a finger, and the chosen one', () => {
    const s = {
        intervals: [
            { interval: '5m' as const, points: 288 },
            { interval: '10m' as const, points: 144 },
            { interval: '30m' as const, points: 48 },
        ],
    };
    expect(intervalChoices(s, 'auto', 120)).toEqual(['30m']);
    expect(intervalChoices(s, 'auto', 260)).toEqual(['10m', '30m']);
    expect(intervalChoices(s, '5m', 120)).toEqual(['5m', '30m']);
});

test('the axis has round times on the workspace clock and says a day once', () => {
    // 10:07 to 11:06 at +05:45.
    const t = axisTicks(
        buckets('2026-05-05T04:22:00Z', 1, 60),
        false,
        5,
        'Asia/Kathmandu',
        'en-GB',
    );
    expect(t.map((x) => x.main)).toEqual(['10:15', '10:30', '10:45', '11:00']);
    expect(t.map((x) => x.day)).toEqual(['5 May', null, null, null]);
    // Three days of hours have no room for times: the days.
    const d = axisTicks(
        buckets('2026-05-04T21:00:00Z', 60, 72),
        false,
        3,
        'Europe/Istanbul',
        'en-GB',
    );
    expect(d.map((x) => x.day)).toEqual(['5 May', '6 May', '7 May']);
    // Two hours of a day before them give their place to the next day.
    const late = axisTicks(
        buckets('2026-05-04T19:00:00Z', 60, 74),
        false,
        4,
        'Europe/Istanbul',
        'en-GB',
    );
    expect(late.map((x) => x.day)).toEqual(['5 May', '6 May', '7 May']);
    const daily = axisTicks(
        buckets('2026-05-04T21:00:00Z', 1440, 20),
        true,
        5,
        'Europe/Istanbul',
        'en-GB',
    );
    expect(daily).toHaveLength(5);
    expect(daily[0]).toEqual({ index: 0, main: '5 May', day: null });
});

test('an interval is named by its start and end', () => {
    const r = activityRows(series)[0]!;
    expect(rowLabel(r, false, 'Europe/Istanbul', 'en-GB')).toBe(
        '5 May 13:00–13:05',
    );
    expect(rowLabel(r, true, 'Europe/Istanbul', 'en-GB')).toBe('5 May');
});
