'use client';

import { useMemo, useState } from 'react';
import {
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    Line,
    LineChart,
    Pie,
    PieChart,
    XAxis,
    YAxis,
} from 'recharts';
import { ChartColumn, Table2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    ChartContainer,
    ChartTooltip,
    type ChartConfig,
} from '@/components/ui/chart';
import { useT } from '@/i18n/client';
import {
    chartTable,
    formatValue,
    type AssistantChart,
} from '@/lib/assistant-view';
import { seriesColor, seriesDash } from '@/lib/series-colors';
import { TableView, ViewCard } from './table-part';
import { useViewFormat } from './use-view-format';

const short = (s: string, n: number) =>
    s.length > n ? `${s.slice(0, n - 1)}…` : s;

type Row = { at: number } & Record<string, number | null>;
type Tip = {
    active?: boolean;
    payload?: readonly { payload?: unknown }[];
};

/**
 * A chart of the assistant: one scale, the panel's series colours, the value
 * under the pointer or the arrow keys, and the same numbers as a table.
 */
export function ChartPart({ chart }: { chart: AssistantChart }) {
    const t = useT();
    const f = useViewFormat();
    const [asTable, setAsTable] = useState(false);
    const names = useMemo(
        () =>
            chart.categories.map((c) => formatValue(f, c, chart.category_kind)),
        [chart, f],
    );
    const value = (v: number | null | undefined) =>
        formatValue(f, v, chart.unit, chart.currency);
    const rows = useMemo(
        () =>
            chart.categories.map((_, i) => {
                const r: Row = { at: i };
                chart.series.forEach((s, k) => {
                    r[`s${k}`] = s.values[i] ?? null;
                });
                return r;
            }),
        [chart],
    );
    const config: ChartConfig = Object.fromEntries(
        chart.series.map((s, i) => [
            `s${i}`,
            { label: s.label, color: seriesColor(i) },
        ]),
    );
    const stacked = chart.type === 'stacked_bar';
    // Long names read better beside a bar than under it.
    const sideways =
        chart.type !== 'line' &&
        chart.category_kind !== 'date' &&
        chart.category_kind !== 'datetime' &&
        (names.length > 6 || names.some((n) => n.length > 12));
    const height = sideways
        ? 40 +
          names.length *
              Math.max(28, stacked ? 28 : chart.series.length * 16 + 10)
        : 240;

    const tip = ({ active, payload }: Tip) => {
        const at = (payload?.[0]?.payload as Row | undefined)?.at;
        if (!active || at === undefined) return null;
        return (
            <div className="grid min-w-32 gap-1.5 rounded-lg border bg-background px-2.5 py-1.5 text-xs shadow-xl">
                <p className="font-medium break-words">{names[at]}</p>
                {chart.series.map((s, i) => (
                    <p key={i} className="flex items-center gap-2">
                        <Swatch
                            color={seriesColor(chart.type === 'donut' ? at : i)}
                        />
                        <span className="flex-1 text-muted-foreground">
                            {s.label}
                        </span>
                        <span className="font-medium tabular-nums">
                            {value(s.values[at])}
                        </span>
                    </p>
                ))}
            </div>
        );
    };
    const category = {
        dataKey: 'at',
        tickLine: false,
        axisLine: false,
        tickFormatter: (i: number) => short(names[i] ?? '', sideways ? 18 : 12),
    } as const;
    const measure = {
        tickLine: false,
        axisLine: false,
        tickFormatter: (v: number) => value(v),
    } as const;
    const frame = {
        config,
        role: 'group',
        'aria-label': chart.title,
        className:
            'aspect-auto w-full [&_.recharts-surface:focus-visible]:rounded-md [&_.recharts-surface:focus-visible]:ring-2 [&_.recharts-surface:focus-visible]:ring-ring',
    } as const;

    return (
        <ViewCard
            title={chart.title}
            description={chart.description}
            partial={chart.partial}
            data-testid="assistant-chart"
            data-type={chart.type}
            action={
                <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 shrink-0 text-xs pointer-coarse:h-11"
                    aria-pressed={asTable}
                    onClick={() => setAsTable((v) => !v)}
                    data-testid="assistant-chart-table"
                >
                    {asTable ? <ChartColumn /> : <Table2 />}
                    {t(
                        asTable
                            ? 'assistant.view.showChart'
                            : 'assistant.view.showTable',
                    )}
                </Button>
            }
        >
            {asTable ? (
                <TableView
                    table={chartTable(chart, t('assistant.view.item'))}
                />
            ) : chart.type === 'donut' ? (
                <Donut
                    chart={chart}
                    names={names}
                    config={config}
                    value={value}
                    tip={tip}
                />
            ) : (
                <>
                    <div className={sideways ? 'max-h-96 overflow-y-auto' : ''}>
                        <ChartContainer {...frame} style={{ height }}>
                            {chart.type === 'line' ? (
                                <LineChart
                                    data={rows}
                                    margin={{ left: 0, right: 16, top: 8 }}
                                >
                                    <CartesianGrid vertical={false} />
                                    <XAxis {...category} minTickGap={24} />
                                    <YAxis {...measure} width={64} />
                                    <ChartTooltip content={tip} />
                                    {chart.series.map((_, i) => (
                                        <Line
                                            key={i}
                                            dataKey={`s${i}`}
                                            stroke={seriesColor(i)}
                                            strokeDasharray={seriesDash(i)}
                                            strokeWidth={2}
                                            dot={rows.length < 2}
                                            isAnimationActive={false}
                                        />
                                    ))}
                                </LineChart>
                            ) : (
                                <BarChart
                                    data={rows}
                                    layout={
                                        sideways ? 'vertical' : 'horizontal'
                                    }
                                    margin={{ left: 0, right: 16, top: 8 }}
                                    barGap={2}
                                >
                                    <CartesianGrid
                                        vertical={sideways}
                                        horizontal={!sideways}
                                    />
                                    {sideways ? (
                                        <>
                                            <XAxis type="number" {...measure} />
                                            <YAxis
                                                type="category"
                                                {...category}
                                                width={116}
                                                interval={0}
                                            />
                                        </>
                                    ) : (
                                        <>
                                            <XAxis {...category} />
                                            <YAxis {...measure} width={64} />
                                        </>
                                    )}
                                    <ChartTooltip content={tip} />
                                    {chart.series.map((_, i) => (
                                        <Bar
                                            key={i}
                                            dataKey={`s${i}`}
                                            fill={seriesColor(i)}
                                            stackId={
                                                stacked ? 'all' : undefined
                                            }
                                            stroke="var(--card)"
                                            strokeWidth={stacked ? 2 : 0}
                                            radius={stacked ? 0 : 4}
                                            maxBarSize={28}
                                            isAnimationActive={false}
                                        />
                                    ))}
                                </BarChart>
                            )}
                        </ChartContainer>
                    </div>
                    {chart.series.length > 1 && (
                        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            {chart.series.map((s, i) => (
                                <li
                                    key={i}
                                    className="flex items-center gap-1.5"
                                >
                                    <Swatch
                                        color={seriesColor(i)}
                                        dash={
                                            chart.type === 'line'
                                                ? seriesDash(i)
                                                : undefined
                                        }
                                        line={chart.type === 'line'}
                                    />
                                    {s.label}
                                </li>
                            ))}
                        </ul>
                    )}
                </>
            )}
        </ViewCard>
    );
}

/** A series' mark: a square, or the line as it is drawn. */
function Swatch({
    color,
    dash,
    line,
}: {
    color: string;
    dash?: string;
    line?: boolean;
}) {
    if (!line)
        return (
            <span
                aria-hidden
                className="size-2.5 shrink-0 rounded-[2px]"
                style={{ background: color }}
            />
        );
    return (
        <svg aria-hidden viewBox="0 0 18 4" className="h-1 w-4.5 shrink-0">
            <line
                x1="0"
                x2="18"
                y1="2"
                y2="2"
                stroke={color}
                strokeWidth="3"
                strokeDasharray={dash}
            />
        </svg>
    );
}

/** The parts of one whole, each with its value and share beside it. */
function Donut({
    chart,
    names,
    config,
    value,
    tip,
}: {
    chart: AssistantChart;
    names: string[];
    config: ChartConfig;
    value: (v: number | null | undefined) => string;
    tip: (p: Tip) => React.ReactNode;
}) {
    const t = useT();
    const f = useViewFormat();
    const parts = names.map((name, i) => ({
        at: i,
        name,
        s0: chart.series[0]?.values[i] ?? 0,
    }));
    const total = parts.reduce((a, p) => a + p.s0, 0);
    return (
        <div className="flex flex-wrap items-center gap-4">
            <ChartContainer
                config={config}
                className="aspect-square size-36 shrink-0"
                role="img"
                aria-label={chart.title}
            >
                <PieChart accessibilityLayer={false}>
                    <ChartTooltip content={tip} />
                    <Pie
                        data={parts.filter((p) => p.s0 > 0)}
                        rootTabIndex={-1}
                        dataKey="s0"
                        nameKey="name"
                        innerRadius={44}
                        outerRadius={66}
                        paddingAngle={2}
                        strokeWidth={0}
                        isAnimationActive={false}
                    >
                        {parts
                            .filter((p) => p.s0 > 0)
                            .map((p) => (
                                <Cell key={p.at} fill={seriesColor(p.at)} />
                            ))}
                    </Pie>
                </PieChart>
            </ChartContainer>
            <ul className="min-w-40 flex-1 space-y-1.5 text-xs">
                {parts.map((p) => (
                    <li key={p.at} className="flex items-center gap-2">
                        <Swatch color={seriesColor(p.at)} />
                        <span className="min-w-0 flex-1 break-words text-muted-foreground">
                            {p.name}
                        </span>
                        <span className="font-medium tabular-nums">
                            {value(p.s0)}{' '}
                            {total > 0 && (
                                <span className="font-normal text-muted-foreground">
                                    {f.percent(p.s0 / total)}
                                </span>
                            )}
                        </span>
                    </li>
                ))}
                <li className="flex gap-2 border-t pt-1.5 font-medium">
                    <span className="flex-1">{t('assistant.view.total')}</span>
                    <span className="tabular-nums">{value(total)}</span>
                </li>
            </ul>
        </div>
    );
}
