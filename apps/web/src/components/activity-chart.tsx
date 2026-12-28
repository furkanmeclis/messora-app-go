'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
    Area,
    CartesianGrid,
    ComposedChart,
    Line,
    XAxis,
    YAxis,
    type XAxisTickContentProps,
} from 'recharts';
import { useDisplayPrefs } from '@/components/display-preferences';
import {
    ChartContainer,
    ChartTooltip,
    ChartTooltipContent,
    type ChartConfig,
} from '@/components/ui/chart';
import { useNumbers, useT } from '@/i18n/client';
import {
    ACTIVITY_KEYS,
    activityRows,
    axisLabels,
    axisTicks,
    bucketLabel,
    stepRows,
    type ActivityKey,
    type ActivityRow,
    type ActivitySeries,
} from '@/lib/activity-series';
import type { DisplayPrefs } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Colours of the steps on one chart. Read is a darker blue than on the
 * cards: next to delivered both must be told apart, also when colour
 * vision is impaired. The dashes say the same without colour.
 */
export const ACTIVITY_STYLE: Record<
    ActivityKey,
    { theme: { light: string; dark: string }; dash?: string }
> = {
    sent: { theme: { light: 'var(--chart-1)', dark: 'var(--chart-1)' } },
    delivered: { theme: { light: 'var(--chart-2)', dark: 'var(--chart-2)' } },
    read: {
        theme: { light: 'oklch(0.5 0.1 235)', dark: 'oklch(0.55 0.13 235)' },
        dash: '7 2',
    },
    replied: {
        theme: { light: 'var(--warning)', dark: 'var(--warning)' },
        dash: '2 2',
    },
    failed: {
        theme: { light: 'var(--destructive)', dark: 'var(--destructive)' },
        dash: '7 2 2 2',
    },
};

/** The width of an element, to label the axis no denser than it fits. */
function useWidth() {
    const ref = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(640);
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const o = new ResizeObserver(([e]) => {
            if (e) setWidth(e.contentRect.width);
        });
        o.observe(el);
        return () => o.disconnect();
    }, []);
    return [ref, width] as const;
}

/**
 * A campaign's activity over time: a step per interval (nothing is drawn
 * between two of them that did not happen), the switches for the measures
 * and the same numbers as a table. `series` is the API's CampaignSeries.
 */
export function ActivityChart({
    series,
    label,
    cumulative = false,
    className,
}: {
    series: ActivitySeries;
    /** What the chart shows, for screen readers. */
    label: string;
    cumulative?: boolean;
    className?: string;
}) {
    const t = useT();
    const { number: n } = useNumbers();
    const viewer = useDisplayPrefs();
    const prefs = useMemo(
        () => ({ ...viewer, timeZone: series.timezone }),
        [viewer, series.timezone],
    );
    const [box, width] = useWidth();
    const [hidden, setHidden] = useState<readonly ActivityKey[]>([]);
    const shown = ACTIVITY_KEYS.filter((k) => !hidden.includes(k));
    const daily = series.interval === '1d';
    const rows = useMemo(
        () => activityRows(series, cumulative),
        [series, cumulative],
    );
    const data = useMemo(() => stepRows(rows), [rows]);
    const ticks = useMemo(
        () => axisTicks(rows, series.timezone, Math.floor((width - 48) / 56)),
        [rows, series.timezone, width],
    );
    const labels = useMemo(
        () => axisLabels(ticks, daily, prefs),
        [ticks, daily, prefs],
    );
    const config: ChartConfig = Object.fromEntries(
        ACTIVITY_KEYS.map((k) => [
            k,
            {
                label: t(`analytics.hourly.${k}`),
                theme: ACTIVITY_STYLE[k].theme,
            },
        ]),
    );
    // The closing row repeats the last bucket at its end.
    const named = (at: number) => {
        const r = rows.findLast((x) => x.at <= at);
        return r ? bucketLabel(r, daily, prefs) : '';
    };
    const tick = ({ x, y, payload }: XAxisTickContentProps) => {
        const l = labels.get(Number(payload.value));
        return (
            <text
                x={x}
                y={y}
                textAnchor="middle"
                className="fill-muted-foreground"
            >
                <tspan x={x} dy="0.9em">
                    {l?.main}
                </tspan>
                {l?.day && (
                    <tspan x={x} dy="1.25em" className="font-medium">
                        {l.day}
                    </tspan>
                )}
            </text>
        );
    };
    return (
        <div ref={box} className={cn('min-w-0 space-y-3', className)}>
            <div
                role="group"
                aria-label={t('analytics.activity.measures')}
                className="flex flex-wrap gap-1.5"
            >
                {ACTIVITY_KEYS.map((k) => {
                    const on = !hidden.includes(k);
                    return (
                        <button
                            key={k}
                            type="button"
                            aria-pressed={on}
                            data-testid={`activity-measure-${k}`}
                            onClick={() =>
                                setHidden(
                                    on
                                        ? [...hidden, k]
                                        : hidden.filter((x) => x !== k),
                                )
                            }
                            className={cn(
                                'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:min-h-10 pointer-coarse:px-3',
                                !on &&
                                    'border-dashed text-muted-foreground line-through',
                            )}
                        >
                            <Swatch of={k} off={!on} />
                            {t(`analytics.hourly.${k}`)}
                        </button>
                    );
                })}
            </div>
            <ChartContainer
                config={config}
                className="aspect-auto h-64 w-full [&_.recharts-surface:focus-visible]:rounded-md [&_.recharts-surface:focus-visible]:ring-2 [&_.recharts-surface:focus-visible]:ring-ring"
                role="group"
                aria-label={label}
                data-testid="activity-chart"
                data-interval={series.interval}
            >
                <ComposedChart
                    data={data}
                    margin={{ left: 0, right: 16, top: 8 }}
                >
                    <CartesianGrid vertical={false} />
                    <XAxis
                        dataKey="at"
                        type="number"
                        scale="time"
                        domain={['dataMin', 'dataMax']}
                        ticks={ticks}
                        tick={tick}
                        interval={0}
                        height={36}
                        tickLine={false}
                        axisLine={false}
                    />
                    <YAxis
                        tickLine={false}
                        axisLine={false}
                        allowDecimals={false}
                        tickFormatter={(v: number) => n(v)}
                        width={48}
                    />
                    <ChartTooltip
                        content={
                            <ChartTooltipContent
                                indicator="line"
                                labelFormatter={(_, items) =>
                                    named(Number(items[0]?.payload?.at))
                                }
                            />
                        }
                    />
                    {shown.map((k) =>
                        // One measure alone reads as columns.
                        shown.length === 1 ? (
                            <Area
                                key={k}
                                dataKey={k}
                                type="stepAfter"
                                stroke={`var(--color-${k})`}
                                fill={`var(--color-${k})`}
                                fillOpacity={0.35}
                                strokeWidth={1.5}
                                dot={false}
                                isAnimationActive={false}
                            />
                        ) : (
                            <Line
                                key={k}
                                dataKey={k}
                                type="stepAfter"
                                stroke={`var(--color-${k})`}
                                strokeDasharray={ACTIVITY_STYLE[k].dash}
                                strokeWidth={2}
                                dot={false}
                                isAnimationActive={false}
                            />
                        ),
                    )}
                </ComposedChart>
            </ChartContainer>
            <details className="text-xs">
                <summary className="w-fit cursor-pointer text-muted-foreground hover:text-foreground">
                    {t('overview.home.dashboard.table')}
                </summary>
                <div
                    className="mt-2 max-h-56 overflow-auto"
                    tabIndex={0}
                    role="region"
                    aria-label={label}
                >
                    <table
                        className="w-full tabular-nums"
                        data-testid="activity-table"
                    >
                        <thead className="sticky top-0 bg-card text-muted-foreground">
                            <tr>
                                <th
                                    scope="col"
                                    className="py-1 text-left font-medium"
                                >
                                    {t(
                                        daily
                                            ? 'analytics.activity.day'
                                            : 'analytics.activity.time',
                                    )}
                                </th>
                                {shown.map((k) => (
                                    <th
                                        key={k}
                                        scope="col"
                                        className="py-1 pl-2 text-right font-medium sm:pl-3"
                                    >
                                        {t(`analytics.hourly.${k}`)}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((r, i) => (
                                <tr key={r.at} className="border-t">
                                    <th
                                        scope="row"
                                        className="py-1 text-left font-normal"
                                    >
                                        <BucketName
                                            of={r}
                                            before={rows[i - 1]}
                                            daily={daily}
                                            prefs={prefs}
                                        />
                                    </th>
                                    {shown.map((k) => (
                                        <td
                                            key={k}
                                            className="py-1 pl-2 text-right sm:pl-3"
                                        >
                                            {n(r[k])}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </details>
        </div>
    );
}

/** The interval in the table; a day already named above is only read out. */
function BucketName({
    of,
    before,
    daily,
    prefs,
}: {
    of: ActivityRow;
    before?: ActivityRow;
    daily: boolean;
    prefs: DisplayPrefs;
}) {
    const day = (r: ActivityRow) => bucketLabel(r, true, prefs);
    if (daily) return day(of);
    const said = before !== undefined && day(before) === day(of);
    return (
        <>
            <span
                className={said ? 'sr-only' : 'block text-muted-foreground'}
            >{`${day(of)} `}</span>
            <span className="whitespace-nowrap">
                {bucketLabel(of, false, prefs).slice(day(of).length + 1)}
            </span>
        </>
    );
}

/** The measure's line as it is drawn. */
function Swatch({ of, off }: { of: ActivityKey; off: boolean }) {
    const { theme, dash } = ACTIVITY_STYLE[of];
    return (
        <svg
            aria-hidden
            viewBox="0 0 18 4"
            className={cn(
                'h-1 w-4.5 text-(--light) dark:text-(--dark)',
                off && 'opacity-40',
            )}
            style={
                {
                    '--light': theme.light,
                    '--dark': theme.dark,
                } as React.CSSProperties
            }
        >
            <line
                x1="0"
                x2="18"
                y1="2"
                y2="2"
                stroke="currentColor"
                strokeWidth="3"
                strokeDasharray={dash}
            />
        </svg>
    );
}
