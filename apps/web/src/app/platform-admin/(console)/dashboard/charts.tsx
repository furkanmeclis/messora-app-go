'use client';

import Link from 'next/link';
import {
    Area,
    CartesianGrid,
    ComposedChart,
    Line,
    Pie,
    PieChart,
    XAxis,
    YAxis,
} from 'recharts';
import { useFormatDate } from '@/components/display-preferences';
import { ChartContainer, ChartTooltip } from '@/components/ui/chart';
import { useLocale, useNumbers, useT } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';
import type { TrendPoint } from '@/lib/admin-period';
import { CardEmpty, DashCard, useUnit, useView, type Unit } from './cards';

export type TrendView = {
    id: string;
    label: string;
    unit: Unit;
    points: TrendPoint[];
    /** What to say when nothing happened in either period. */
    empty: string;
    note?: string;
};

/** A figure per day (or week), with the period before as a dashed line. */
export function TrendCard({
    title,
    icon,
    views,
    compare,
    weekly,
    testId,
}: {
    title: string;
    icon?: React.ReactNode;
    views: TrendView[];
    compare: boolean;
    weekly: boolean;
    testId?: string;
}) {
    const t = useT();
    const locale = intlLocale(useLocale());
    const formatDate = useFormatDate();
    const format = useUnit();
    const { view, picker } = useView(views, title);
    const day = (d: string) => (d ? formatDate(`${d}T12:00:00Z`) : '—');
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
    const points = view?.points ?? [];
    const nothing = points.every(
        (p) => p.value === 0 && (!compare || p.previous === 0),
    );
    const note = [weekly && t('dashboard.trend.weekly'), view?.note]
        .filter(Boolean)
        .join(' ');
    return (
        <DashCard title={title} icon={icon} action={picker} testId={testId}>
            {!view || nothing ? (
                <CardEmpty>{view?.empty}</CardEmpty>
            ) : (
                <>
                    {compare && (
                        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            <li className="flex items-center gap-1.5">
                                <span
                                    aria-hidden
                                    className="h-0.5 w-4 rounded bg-chart-1"
                                />
                                {t('dashboard.trend.now')}
                            </li>
                            <li className="flex items-center gap-1.5">
                                <span
                                    aria-hidden
                                    className="w-4 border-t-2 border-dashed border-muted-foreground/60"
                                />
                                {t('dashboard.trend.before')}
                            </li>
                        </ul>
                    )}
                    <ChartContainer
                        config={{
                            value: {
                                label: view.label,
                                color: 'var(--chart-1)',
                            },
                        }}
                        className="aspect-auto min-h-48 w-full flex-1"
                    >
                        <ComposedChart
                            data={points}
                            margin={{ left: 0, right: 8, top: 8 }}
                            accessibilityLayer
                        >
                            <CartesianGrid vertical={false} />
                            <XAxis
                                dataKey="date"
                                tickLine={false}
                                axisLine={false}
                                minTickGap={32}
                                tickFormatter={short}
                            />
                            <YAxis
                                tickLine={false}
                                axisLine={false}
                                width={48}
                                allowDecimals={false}
                                tickFormatter={(v: number) => compact.format(v)}
                            />
                            <ChartTooltip
                                content={({ active, payload }) => {
                                    const p = payload?.[0]?.payload as
                                        TrendPoint | undefined;
                                    if (!active || !p) return null;
                                    return (
                                        <div className="grid min-w-44 gap-1.5 rounded-lg border bg-background px-3 py-2 text-xs shadow-xl">
                                            <TipRow
                                                label={day(p.date)}
                                                value={format(
                                                    p.value,
                                                    view.unit,
                                                )}
                                                strong
                                            />
                                            {compare && (
                                                <TipRow
                                                    label={day(p.previousDate)}
                                                    value={format(
                                                        p.previous,
                                                        view.unit,
                                                    )}
                                                />
                                            )}
                                        </div>
                                    );
                                }}
                            />
                            <Area
                                dataKey="value"
                                type="linear"
                                stroke="var(--color-value)"
                                strokeWidth={2}
                                fill="var(--color-value)"
                                fillOpacity={0.12}
                                dot={
                                    points.length < 15
                                        ? { r: 3, fillOpacity: 1 }
                                        : false
                                }
                                activeDot={{ r: 4 }}
                                isAnimationActive={false}
                            />
                            {compare && (
                                <Line
                                    dataKey="previous"
                                    type="linear"
                                    stroke="var(--muted-foreground)"
                                    strokeOpacity={0.6}
                                    strokeWidth={2}
                                    strokeDasharray="4 4"
                                    dot={false}
                                    activeDot={false}
                                    isAnimationActive={false}
                                />
                            )}
                        </ComposedChart>
                    </ChartContainer>
                    {note && (
                        <p className="text-xs text-muted-foreground">{note}</p>
                    )}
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
                                        <th className="pb-1 pl-3 text-right font-medium">
                                            {view.label}
                                        </th>
                                        {compare && (
                                            <th className="pb-1 pl-3 text-right font-medium">
                                                {t('dashboard.trend.before')}
                                            </th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody>
                                    {points.toReversed().map((p) => (
                                        <tr key={p.date} className="border-t">
                                            <td className="py-1 whitespace-nowrap">
                                                {day(p.date)}
                                            </td>
                                            <td className="py-1 pl-3 text-right tabular-nums">
                                                {format(p.value, view.unit)}
                                            </td>
                                            {compare && (
                                                <td className="py-1 pl-3 text-right tabular-nums">
                                                    {format(
                                                        p.previous,
                                                        view.unit,
                                                    )}
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </details>
                </>
            )}
        </DashCard>
    );
}

function TipRow({
    label,
    value,
    strong,
}: {
    label: string;
    value: string;
    strong?: boolean;
}) {
    return (
        <span className="flex items-center gap-1.5">
            <span
                aria-hidden
                className={
                    strong
                        ? 'h-0.5 w-3 rounded bg-chart-1'
                        : 'w-3 border-t-2 border-dashed border-muted-foreground/60'
                }
            />
            <span className="text-muted-foreground">{label}</span>
            <span className="ml-auto pl-4 font-medium tabular-nums">
                {value}
            </span>
        </span>
    );
}

export type DonutPart = {
    id: string;
    label: string;
    value: number;
    /** A CSS colour that stays with the part, whatever its rank. */
    color: string;
    href?: string;
};
export type DonutView = {
    id: string;
    label: string;
    unit: Unit;
    parts: DonutPart[];
};

/** The parts of a whole, with the total in the middle and every value named. */
export function DonutCard({
    title,
    icon,
    views,
    total,
    empty,
    testId,
}: {
    title: string;
    icon?: React.ReactNode;
    views: DonutView[];
    /** Under the number in the middle. */
    total: string;
    empty: string;
    testId?: string;
}) {
    const format = useUnit();
    const { percent } = useNumbers();
    const { view, picker } = useView(views, title);
    const parts = view?.parts ?? [];
    const sum = parts.reduce((n, p) => n + p.value, 0);
    return (
        <DashCard title={title} icon={icon} action={picker} testId={testId}>
            {!view || sum === 0 ? (
                <CardEmpty>{empty}</CardEmpty>
            ) : (
                <>
                    <div className="relative mx-auto size-48">
                        <ChartContainer
                            config={{}}
                            className="aspect-square size-48"
                        >
                            <PieChart accessibilityLayer>
                                <ChartTooltip
                                    content={({ active, payload }) => {
                                        const p = payload?.[0]?.payload as
                                            DonutPart | undefined;
                                        if (!active || !p) return null;
                                        return (
                                            <div className="rounded-lg border bg-background px-3 py-2 text-xs shadow-xl">
                                                <span className="text-muted-foreground">
                                                    {p.label}
                                                </span>{' '}
                                                <span className="font-medium tabular-nums">
                                                    {format(p.value, view.unit)}
                                                </span>
                                            </div>
                                        );
                                    }}
                                />
                                <Pie
                                    data={parts
                                        .filter((p) => p.value > 0)
                                        .map((p) => ({ ...p, fill: p.color }))}
                                    dataKey="value"
                                    nameKey="label"
                                    innerRadius={66}
                                    outerRadius={90}
                                    startAngle={90}
                                    endAngle={-270}
                                    stroke="var(--card)"
                                    strokeWidth={2}
                                    isAnimationActive={false}
                                />
                            </PieChart>
                        </ChartContainer>
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                            <span className="max-w-32 text-lg leading-tight font-semibold tabular-nums">
                                {format(sum, view.unit)}
                            </span>
                            <span className="text-xs text-muted-foreground">
                                {total}
                            </span>
                        </div>
                    </div>
                    <ul className="grid gap-0.5 text-sm">
                        {parts.map((p) => {
                            const body = (
                                <>
                                    <span
                                        aria-hidden
                                        className="size-2.5 shrink-0 rounded-[3px]"
                                        style={{ background: p.color }}
                                    />
                                    <span className="min-w-0 truncate">
                                        {p.label}
                                    </span>
                                    <span className="ml-auto shrink-0 font-medium tabular-nums">
                                        {format(p.value, view.unit)}
                                    </span>
                                    <span className="w-11 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
                                        {percent(p.value / sum, 0)}
                                    </span>
                                </>
                            );
                            const cls =
                                '-mx-2 flex items-center gap-2 rounded-lg px-2 py-1';
                            return (
                                <li key={p.id}>
                                    {p.href ? (
                                        <Link
                                            href={p.href}
                                            className={`${cls} transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50`}
                                        >
                                            {body}
                                        </Link>
                                    ) : (
                                        <div className={cls}>{body}</div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </>
            )}
        </DashCard>
    );
}
