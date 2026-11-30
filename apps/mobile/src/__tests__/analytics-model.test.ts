import {
    breakdownBars,
    forecastRows,
    funnelSegments,
    hourlySeries,
    metricValue,
    reachSegments,
    reactionSegments,
} from '@/features/analytics/model';

const metrics = [
    { key: 'audience', source: 'system', value: 100 },
    { key: 'sent', source: 'meta', value: 90 },
    { key: 'delivered', source: 'meta', value: 80 },
    { key: 'read', source: 'meta', value: 50 },
    { key: 'failed', source: 'meta', value: 5 },
    { key: 'pending', source: 'system', value: 0 },
    { key: 'positive', source: 'system', value: 7 },
    { key: 'negative', source: 'system', value: 0 },
    { key: 'opted_out', source: 'system', value: 2 },
] as never;

const id = (k: string) => k;

test('the funnel is split into disjoint stages', () => {
    const a = { metrics };
    expect(metricValue(a, 'audience')).toBe(100);
    expect(metricValue(a, 'missing')).toBe(0);
    expect(funnelSegments(a, id)).toEqual([
        { label: 'read', value: 50, tone: 'success' },
        { label: 'delivered', value: 30, tone: 'primary' },
        { label: 'sent', value: 10, tone: 'ai' },
        { label: 'failed', value: 5, tone: 'danger' },
    ]);
    expect(reactionSegments(a, id).map((s) => s.label)).toEqual([
        'positive',
        'opted_out',
    ]);
});

test('reach classes sort biggest first and drop zeros', () => {
    expect(
        reachSegments({ reached: 80, temporary: 5, undeliverable: 0 }, id),
    ).toEqual([
        { label: 'reached', value: 80, tone: 'success' },
        { label: 'temporary', value: 5, tone: 'warning' },
    ]);
});

test('hourly series are sorted by hour', () => {
    const s = hourlySeries(
        [
            {
                hour: '2026-12-01T10:00:00Z',
                sent: 0,
                delivered: 5,
                read: 9,
                replied: 1,
                failed: 0,
            },
            {
                hour: '2026-12-01T09:00:00Z',
                sent: 40,
                delivered: 30,
                read: 10,
                replied: 2,
                failed: 1,
            },
        ],
        'en-GB',
    );
    expect(s.sent.map((p) => p.value)).toEqual([40, 0]);
    expect(s.read.map((p) => p.value)).toEqual([10, 9]);
});

test('forecast rows and breakdown bars', () => {
    expect(
        forecastRows([
            {
                metric: 'sent',
                forecast: 90,
                actual: 92,
                delta: 2,
                delta_pct: 2.2,
            },
            {
                metric: 'x',
                forecast: null,
                actual: null,
                delta: null,
                delta_pct: null,
            },
        ]),
    ).toEqual([{ metric: 'sent', forecast: 90, actual: 92, deltaPct: 2.2 }]);
    const bars = breakdownBars([
        {
            key: 'a',
            label: 'A',
            recipients: 10,
            sent: 10,
            delivered: 10,
            read: 5,
            replied: 1,
            positive: 0,
            negative: 0,
            opted_out: 0,
            cost: '0',
        },
        {
            key: 'b',
            label: '',
            recipients: 20,
            sent: 20,
            delivered: 0,
            read: 0,
            replied: 0,
            positive: 0,
            negative: 0,
            opted_out: 0,
            cost: '0',
        },
    ]);
    expect(bars.map((b) => b.label)).toEqual(['b', 'A']);
    expect(bars[1]!.readRatio).toBe(0.5);
    expect(bars[0]!.readRatio).toBe(0);
});
