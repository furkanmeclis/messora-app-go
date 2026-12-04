'use client';

import { ChartColumn } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { useFormatDate } from '@/components/display-preferences';
import { ChartContainer, ChartTooltip } from '@/components/ui/chart';
import { useLocale, useT } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';

export type DailySeries = { id: string; label: string };

/**
 * Amounts per day as (stacked) bars, with a legend when there are two
 * series and the same figures as a table. Without any amount it says so
 * instead of drawing an empty grid.
 */
export function DailyChart({
    series,
    points,
    format,
    extra,
    empty,
    emptyHint,
    testId,
}: {
    /** At most two: the colours are told apart by everyone. */
    series: DailySeries[];
    points: ({ date: string } & Record<string, number | string>)[];
    format: (v: number) => string;
    /** Only in the tooltip and the table. */
    extra?: DailySeries & { format?: (v: number) => string };
    empty: string;
    emptyHint?: string;
    testId?: string;
}) {
    const t = useT();
    const locale = intlLocale(useLocale());
    const formatDate = useFormatDate();
    const day = (d: string) => formatDate(`${d}T12:00:00Z`);
    const short = (d: string) =>
        new Intl.DateTimeFormat(locale, {
            day: 'numeric',
            month: 'short',
            timeZone: 'UTC',
        }).format(new Date(`${d}T12:00:00Z`));
    const compact = new Intl.NumberFormat(locale, {
        notation: 'compact',
        maximumFractionDigits: 1,
    });
    const text = (p: (typeof points)[number], s: DailySeries) =>
        (s === extra && extra.format ? extra.format : format)(at(p, s.id));
    const at = (p: (typeof points)[number], id: string) => Number(p[id] ?? 0);
    if (points.every((p) => series.every((s) => at(p, s.id) === 0))) {
        return (
            <div
                className="flex h-44 flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 text-center"
                data-testid={testId}
                data-empty
            >
                <ChartColumn
                    className="size-6 text-muted-foreground"
                    aria-hidden
                />
                <p className="text-sm font-medium">{empty}</p>
                {emptyHint && (
                    <p className="max-w-xs text-sm text-muted-foreground">
                        {emptyHint}
                    </p>
                )}
            </div>
        );
    }
    const columns = extra ? [...series, extra] : series;
    return (
        <div className="grid gap-3" data-testid={testId}>
            {series.length > 1 && (
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    {series.map((s, i) => (
                        <li key={s.id} className="flex items-center gap-1.5">
                            <span
                                className="size-2.5 rounded-[3px]"
                                style={{ background: `var(--chart-${i + 1})` }}
                                aria-hidden
                            />
                            {s.label}
                        </li>
                    ))}
                </ul>
            )}
            <ChartContainer
                config={Object.fromEntries(
                    series.map((s, i) => [
                        s.id,
                        { label: s.label, color: `var(--chart-${i + 1})` },
                    ]),
                )}
                className="aspect-auto h-52 w-full sm:h-60"
            >
                <BarChart
                    data={points}
                    margin={{ left: 0, right: 4, top: 8 }}
                    barCategoryGap="22%"
                    accessibilityLayer
                >
                    <CartesianGrid vertical={false} />
                    <XAxis
                        dataKey="date"
                        tickLine={false}
                        axisLine={false}
                        minTickGap={28}
                        tickFormatter={short}
                    />
                    <YAxis
                        tickLine={false}
                        axisLine={false}
                        width={52}
                        allowDecimals={false}
                        tickFormatter={(v: number) => compact.format(v)}
                    />
                    <ChartTooltip
                        content={({ active, payload }) => {
                            const p = payload?.[0]?.payload as
                                (typeof points)[number] | undefined;
                            if (!active || !p) return null;
                            return (
                                <div className="grid min-w-40 gap-1.5 rounded-lg border bg-background px-3 py-2 text-xs shadow-xl">
                                    <span className="font-medium">
                                        {day(p.date)}
                                    </span>
                                    {columns.map((s, i) => (
                                        <span
                                            key={s.id}
                                            className="flex items-center gap-1.5"
                                        >
                                            {i < series.length && (
                                                <span
                                                    className="size-2.5 rounded-[3px]"
                                                    style={{
                                                        background: `var(--chart-${i + 1})`,
                                                    }}
                                                    aria-hidden
                                                />
                                            )}
                                            <span className="text-muted-foreground">
                                                {s.label}
                                            </span>
                                            <span className="ml-auto pl-4 font-medium tabular-nums">
                                                {text(p, s)}
                                            </span>
                                        </span>
                                    ))}
                                </div>
                            );
                        }}
                    />
                    {series.map((s, i) => (
                        <Bar
                            key={s.id}
                            dataKey={s.id}
                            stackId="day"
                            fill={`var(--color-${s.id})`}
                            // A gap of the card's colour between the parts.
                            stroke="var(--card)"
                            strokeWidth={series.length > 1 ? 1 : 0}
                            radius={
                                i === series.length - 1
                                    ? [4, 4, 0, 0]
                                    : undefined
                            }
                            maxBarSize={22}
                            isAnimationActive={false}
                        />
                    ))}
                </BarChart>
            </ChartContainer>
            <details className="text-sm">
                <summary className="w-fit cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                    {t('google.common.asTable')}
                </summary>
                <div className="mt-2 max-h-64 overflow-auto">
                    <table className="w-full">
                        <thead className="text-xs text-muted-foreground">
                            <tr>
                                <th className="pb-1 text-left font-medium">
                                    {t('google.common.day')}
                                </th>
                                {columns.map((s) => (
                                    <th
                                        key={s.id}
                                        className="pb-1 pl-3 text-right font-medium"
                                    >
                                        {s.label}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {points.toReversed().map((p) => (
                                <tr key={p.date} className="border-t">
                                    <td className="py-1 whitespace-nowrap">
                                        {day(p.date)}
                                    </td>
                                    {columns.map((s) => (
                                        <td
                                            key={s.id}
                                            className="py-1 pl-3 text-right tabular-nums"
                                        >
                                            {text(p, s)}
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
