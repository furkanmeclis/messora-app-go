import {
    aiCostOf,
    breakdownBars,
    forecastRows,
    metricValue,
    overTime,
    sentByStart,
    startedWithin,
} from '@/features/analytics/model';

const now = new Date('2026-12-04T22:30:00Z');

test('a missing metric counts as zero', () => {
    const metrics = [{ key: 'sent', source: 'meta', value: 90 }] as never;
    expect(metricValue({ metrics }, 'sent')).toBe(90);
    expect(metricValue({ metrics }, 'missing')).toBe(0);
});

test("a period is calendar days on the person's clock", () => {
    const c = [
        { started_at: '2026-12-04T10:00:00Z' },
        { started_at: '2026-11-28T21:30:00Z' },
        { started_at: null },
    ];
    // In Istanbul it is already 5 December, and that start was on the 29th.
    expect(startedWithin(c, 7, 'Europe/Istanbul', now)).toHaveLength(2);
    // In UTC it was on the 28th: seven days with today.
    expect(startedWithin(c, 7, 'UTC', now)).toHaveLength(2);
    expect(startedWithin(c, 6, 'UTC', now)).toHaveLength(1);
});

test('sent messages by day, and by week for a long period', () => {
    const c = [
        { started_at: '2026-12-04T10:00:00Z', sent: 5 },
        { started_at: '2026-12-04T12:00:00Z', sent: 2 },
        { started_at: '2026-12-02T12:00:00Z', sent: 1 },
        { started_at: '2026-10-01T12:00:00Z', sent: 9 },
    ];
    const days = sentByStart(c, 7, 'UTC', 'en-GB', now);
    expect(days.map((d) => d.value)).toEqual([0, 0, 0, 0, 1, 0, 7]);
    expect(days[6]!.label).toBe('4 Dec');
    const weeks = sentByStart(c, 90, 'UTC', 'en-GB', now);
    expect(weeks).toHaveLength(13);
    expect(weeks[12]).toEqual({ value: 8, label: '28 Nov – 4 Dec' });
    expect(weeks.reduce((s, w) => s + w.value, 0)).toBe(17);
});

const hour = (at: string, read: number) => ({
    hour: at,
    sent: 0,
    delivered: 0,
    read,
    replied: 0,
    failed: 0,
});

test('over time: quiet hours are kept, long campaigns go by day', () => {
    const short = overTime(
        [hour('2026-12-01T12:00:00Z', 9), hour('2026-12-01T09:00:00Z', 4)],
        'read',
        'UTC',
        'en-GB',
    );
    expect(short.map((p) => p.value)).toEqual([4, 0, 0, 9]);
    const long = overTime(
        [
            hour('2026-12-01T09:00:00Z', 4),
            hour('2026-12-01T10:00:00Z', 1),
            hour('2026-12-04T09:00:00Z', 2),
        ],
        'read',
        'UTC',
        'en-GB',
    );
    expect(long.map((p) => p.value)).toEqual([5, 0, 0, 2]);
    expect(overTime([], 'read', 'UTC', 'en-GB')).toEqual([]);
});

test('the forecast compares counts with both sides known', () => {
    const row = (metric: string, forecast: number | null, actual = 92) => ({
        metric,
        forecast,
        actual,
        delta: 2,
        delta_pct: 2.2,
    });
    expect(
        forecastRows([
            row('sent_rate', 0.9),
            row('read', null),
            row('sent', 90),
        ]),
    ).toEqual([{ metric: 'sent', forecast: 90, actual: 92, deltaPct: 2.2 }]);
});

test('breakdown: biggest first, no share without deliveries', () => {
    const bucket = (key: string, label: string, n: number, d: number) => ({
        key,
        label,
        recipients: n,
        sent: n,
        delivered: d,
        read: d / 2,
        replied: 0,
        positive: 0,
        negative: 0,
        opted_out: 0,
        cost: '0',
    });
    const bars = breakdownBars([
        bucket('a', 'A', 10, 10),
        bucket('b', '', 20, 0),
    ]);
    expect(bars.map((b) => b.label)).toEqual(['b', 'A']);
    expect(bars[1]!.readRatio).toBe(0.5);
    expect(bars[0]!.readRatio).toBeNull();
});

test('AI: money for own keys, credits for Messora AI', () => {
    const row = (cost: string | null, credits: number) =>
        ({ cost, credits, currency: 'USD' }) as never;
    expect(aiCostOf([])).toBeNull();
    expect(aiCostOf([row('1.5', 0)])).toEqual({
        own: [{ cost: '1.5', currency: 'USD' }],
        credits: null,
    });
    expect(aiCostOf([row(null, 12)])).toEqual({ own: [], credits: 12 });
});
