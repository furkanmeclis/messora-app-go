'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CloudDownload, Plug, RefreshCw, TriangleAlert } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import {
    useFormatDate,
    useFormatDateTime,
} from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    ChartContainer,
    ChartTooltip,
    ChartTooltipContent,
} from '@/components/ui/chart';
import { DatePicker } from '@/components/ui/date-picker';
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { useLocale, useT } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';
import { change, PRESETS, preset, type GoogleService } from '@/lib/google';
import type { GoogleResult } from '@/lib/server/google';
import { cn } from '@/lib/utils';
import { refreshGoogleAction, syncGoogleAction } from '../../google-actions';

/** Pieces shared by the Google pages. */

export function useNum() {
    const locale = intlLocale(useLocale());
    return (v: number) => v.toLocaleString(locale);
}

/** An average place in the results; 0 is "none". */
export function usePosition() {
    const locale = intlLocale(useLocale());
    return (v: number) =>
        v > 0
            ? v.toLocaleString(locale, {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
              })
            : '—';
}

export function usePercent() {
    const locale = intlLocale(useLocale());
    return (v: number) =>
        new Intl.NumberFormat(locale, {
            style: 'percent',
            maximumFractionDigits: 1,
        }).format(v);
}

/** Why a section has no data: not connected yet, or Google refused. */
export function Problem({
    result,
    service,
}: {
    result: Extract<GoogleResult<unknown>, { ok: false }>;
    service: GoogleService;
}) {
    const t = useT();
    const missing = result.code === 'GOOGLE_NOT_CONFIGURED';
    return (
        <Empty
            className="border"
            data-testid={missing ? 'google-not-connected' : 'google-failed'}
        >
            <EmptyHeader>
                <EmptyMedia variant="icon">
                    {missing ? <Plug /> : <TriangleAlert />}
                </EmptyMedia>
                <EmptyTitle>
                    {missing
                        ? t('google.notConnected.title')
                        : t('google.failed.title')}
                </EmptyTitle>
                <EmptyDescription>
                    {missing
                        ? t(`google.notConnected.${service}`)
                        : result.message}
                </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
                <Button asChild variant={missing ? 'default' : 'outline'}>
                    <Link href="/settings/google">
                        {missing
                            ? t('google.notConnected.action')
                            : t('google.common.settings')}
                    </Link>
                </Button>
            </EmptyContent>
        </Empty>
    );
}

/** When the data was read, with a button to read it again. */
export function Refresh({
    page,
    params,
    fetchedAt,
}: {
    page: Parameters<typeof refreshGoogleAction>[0];
    params: Parameters<typeof refreshGoogleAction>[1];
    fetchedAt: string;
}) {
    const t = useT();
    const format = useFormatDateTime();
    const [pending, start] = useTransition();
    return (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span suppressHydrationWarning>
                {t('google.common.updated', { time: format(fetchedAt) })}
            </span>
            <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t('google.common.refresh')}
                title={t('google.common.refresh')}
                disabled={pending}
                onClick={() =>
                    start(async () => {
                        notify(await refreshGoogleAction(page, params));
                    })
                }
                data-testid="google-refresh"
            >
                <RefreshCw className={cn(pending && 'animate-spin')} />
            </Button>
        </div>
    );
}

/**
 * When the stored figures were synced (the worker does it every night at
 * 00:00 UTC), with a button that asks for a sync now.
 */
export function SyncInfo({ syncedAt }: { syncedAt?: string }) {
    const t = useT();
    const format = useFormatDateTime();
    const [pending, start] = useTransition();
    return (
        <div
            className="flex items-center gap-2 text-xs text-muted-foreground"
            data-testid="google-synced"
        >
            <span suppressHydrationWarning>
                {syncedAt
                    ? t('google.common.synced', { time: format(syncedAt) })
                    : t('google.common.notSynced')}
            </span>
            <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t('google.common.syncNow')}
                title={t('google.common.syncNow')}
                disabled={pending}
                onClick={() =>
                    start(async () => {
                        notify(await syncGoogleAction());
                    })
                }
                data-testid="google-sync"
            >
                <CloudDownload className={cn(pending && 'animate-pulse')} />
            </Button>
        </div>
    );
}

/** Where a report's figures come from: the store, or Google itself. */
export function Freshness({
    data,
    page,
}: {
    data: {
        from: string;
        to: string;
        source: 'stored' | 'live';
        synced_at?: string;
        fetched_at: string;
    };
    page: 'analytics' | 'search';
}) {
    return data.source === 'stored' ? (
        <SyncInfo syncedAt={data.synced_at} />
    ) : (
        <Refresh
            page={page}
            params={{ from: data.from, to: data.to }}
            fetchedAt={data.fetched_at}
        />
    );
}

/**
 * The report's period: presets up to `last`, or two dates; with `first`
 * (the first stored day) also every stored day. `params` stay in the
 * address.
 */
export function RangeBar({
    path,
    from,
    to,
    last,
    first,
    params,
    children,
}: {
    path: string;
    from: string;
    to: string;
    last: string;
    first?: string;
    params?: Record<string, string>;
    children?: React.ReactNode;
}) {
    const t = useT();
    const router = useRouter();
    const [pending, start] = useTransition();
    const go = (f: string, u: string) =>
        start(() =>
            router.push(
                `${path}?${new URLSearchParams({ ...params, from: f, to: u })}`,
            ),
        );
    const all = first && first < last ? { from: first, to: last } : null;
    return (
        <div
            className={cn(
                'flex flex-wrap items-center gap-x-3 gap-y-2 transition-opacity',
                pending && 'opacity-60',
            )}
            aria-busy={pending}
        >
            <div
                role="group"
                aria-label={t('google.common.presets')}
                className="inline-flex gap-1 rounded-xl bg-muted p-1"
            >
                {PRESETS.map((n) => {
                    const p = preset(last, n);
                    const active = p.from === from && p.to === to;
                    return (
                        <button
                            key={n}
                            type="button"
                            aria-pressed={active}
                            onClick={() => go(p.from, p.to)}
                            className={cn(
                                'h-8 rounded-lg px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-all outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
                                active &&
                                    'bg-background text-foreground shadow-sm',
                            )}
                        >
                            {t('google.common.lastDays', { count: n })}
                        </button>
                    );
                })}
                {all && (
                    <button
                        type="button"
                        aria-pressed={all.from === from && all.to === to}
                        onClick={() => go(all.from, all.to)}
                        className={cn(
                            'h-8 rounded-lg px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-all outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
                            all.from === from &&
                                all.to === to &&
                                'bg-background text-foreground shadow-sm',
                        )}
                        data-testid="google-all-time"
                    >
                        {t('google.common.allTime')}
                    </button>
                )}
            </div>
            <div className="flex min-w-0 items-center gap-2">
                <DatePicker
                    aria-label={t('acquisition.from')}
                    value={from}
                    min={first}
                    max={to}
                    onValueChange={(v) => v && v <= to && go(v, to)}
                />
                <span aria-hidden className="text-muted-foreground">
                    –
                </span>
                <DatePicker
                    aria-label={t('acquisition.to')}
                    value={to}
                    min={from}
                    max={last}
                    onValueChange={(v) => v && v >= from && go(from, v)}
                />
            </div>
            <div className="sm:ml-auto">{children}</div>
        </div>
    );
}

export type Metric<K extends string> = {
    id: K;
    label: string;
    value: string;
    /** For the change against the period before. */
    now: number;
    before: number;
    /** What the figure was before, formatted. */
    beforeText: string;
    /** A lower figure is the better one (positions). */
    lowerIsBetter?: boolean;
    note?: string;
    info?: string;
};

/** The headline figures; those with a daily series choose the chart's. */
export function Metrics<K extends string>({
    items,
    days,
    selected,
    selectable,
    onSelect,
}: {
    items: Metric<K>[];
    days: number;
    selected: K;
    selectable: readonly K[];
    onSelect: (id: K) => void;
}) {
    const t = useT();
    const pct = usePercent();
    return (
        <div className="@container">
            <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
                {items.map((m) => {
                    const c = change(m.now, m.before);
                    const good =
                        c === null || c === 0
                            ? null
                            : c > 0 !== !!m.lowerIsBetter;
                    const can = selectable.includes(m.id);
                    const on = can && selected === m.id;
                    const body = (
                        <>
                            <span
                                className="text-xs font-medium text-muted-foreground"
                                title={m.info}
                            >
                                {m.label}
                            </span>
                            <span className="flex flex-wrap items-baseline gap-x-2">
                                <span
                                    className="text-2xl font-semibold tabular-nums"
                                    data-testid="value"
                                >
                                    {m.value}
                                </span>
                                {c !== null && Math.abs(c) >= 0.001 && (
                                    <span
                                        className={cn(
                                            'text-xs font-medium tabular-nums',
                                            good
                                                ? 'text-success'
                                                : 'text-destructive',
                                        )}
                                    >
                                        <span aria-hidden>
                                            {c > 0 ? '▲' : '▼'}
                                        </span>{' '}
                                        {pct(Math.abs(c))}
                                    </span>
                                )}
                            </span>
                            <span className="text-xs text-muted-foreground">
                                {m.before > 0
                                    ? t('google.common.before', {
                                          value: m.beforeText,
                                          count: days,
                                      })
                                    : t('google.common.noBefore', {
                                          count: days,
                                      })}
                            </span>
                            {(m.note ?? m.info) && (
                                <span className="text-xs text-muted-foreground">
                                    {m.note ?? m.info}
                                </span>
                            )}
                        </>
                    );
                    const cls =
                        'flex flex-col gap-1 rounded-xl bg-card p-4 text-left ring-1 ring-foreground/10';
                    return can ? (
                        <button
                            key={m.id}
                            type="button"
                            aria-pressed={on}
                            onClick={() => onSelect(m.id)}
                            className={cn(
                                cls,
                                'transition-shadow outline-none hover:ring-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50',
                                on && 'ring-2 ring-primary hover:ring-primary',
                            )}
                            data-testid={`metric-${m.id}`}
                        >
                            {body}
                        </button>
                    ) : (
                        <div
                            key={m.id}
                            className={cls}
                            data-testid={`metric-${m.id}`}
                        >
                            {body}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

/** One figure per day. */
export function TrendChart({
    title,
    label,
    points,
    format,
    reversed = false,
    note,
}: {
    title: string;
    label: string;
    /** null: nothing to show for that day (a gap). */
    points: { date: string; value: number | null }[];
    format: (v: number) => string;
    /** Lower is better: 1 at the top. */
    reversed?: boolean;
    note?: string;
}) {
    const t = useT();
    const formatDate = useFormatDate();
    const day = (d: string) => formatDate(`${d}T12:00:00Z`);
    const short = (d: string) =>
        day(d).replace(/[./]\d{4}$|, \d{4}$|^\d{4}-/, '');
    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-sm">{title}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
                <ChartContainer
                    config={{ value: { label, color: 'var(--chart-1)' } }}
                    className="aspect-auto h-56 w-full sm:h-64"
                    data-testid="google-chart"
                >
                    <AreaChart
                        data={points}
                        margin={{ left: 0, right: 12, top: 8 }}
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
                            width={44}
                            reversed={reversed}
                            domain={reversed ? [1, 'auto'] : [0, 'auto']}
                            allowDecimals={false}
                            tickFormatter={(v: number) => format(v)}
                        />
                        <ChartTooltip
                            content={
                                <ChartTooltipContent
                                    labelFormatter={(_, p) =>
                                        day(String(p?.[0]?.payload?.date ?? ''))
                                    }
                                    formatter={(v) => (
                                        <span className="flex w-full justify-between gap-4">
                                            <span className="text-muted-foreground">
                                                {label}
                                            </span>
                                            <span className="font-medium tabular-nums">
                                                {format(Number(v))}
                                            </span>
                                        </span>
                                    )}
                                />
                            }
                        />
                        <Area
                            dataKey="value"
                            type="linear"
                            stroke="var(--color-value)"
                            strokeWidth={2}
                            fill="var(--color-value)"
                            fillOpacity={reversed ? 0 : 0.12}
                            connectNulls={false}
                            dot={
                                points.filter((p) => p.value !== null).length <
                                15
                                    ? { r: 3, fillOpacity: 1 }
                                    : false
                            }
                            activeDot={{ r: 4 }}
                            isAnimationActive={false}
                        />
                    </AreaChart>
                </ChartContainer>
                {note && (
                    <p className="text-xs text-muted-foreground">{note}</p>
                )}
                <details className="text-sm">
                    <summary className="w-fit cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                        {t('google.common.asTable')}
                    </summary>
                    <div className="mt-2 max-h-64 overflow-y-auto">
                        <table className="w-full">
                            <thead className="text-xs text-muted-foreground">
                                <tr>
                                    <th className="pb-1 text-left font-medium">
                                        {t('google.common.day')}
                                    </th>
                                    <th className="pb-1 text-right font-medium">
                                        {label}
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {points.map((p) => (
                                    <tr key={p.date} className="border-t">
                                        <td className="py-1">{day(p.date)}</td>
                                        <td className="py-1 text-right tabular-nums">
                                            {p.value === null
                                                ? '—'
                                                : format(p.value)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </details>
            </CardContent>
        </Card>
    );
}

export type RankColumn<T> = {
    id: string;
    header: string;
    value: (row: T) => React.ReactNode;
    /** Left out on phones. */
    wide?: boolean;
    /** The column's width, when not the usual one. */
    className?: string;
};

const SHOWN = 10;

/** A ranked list: a name and its figures, the first rows until asked. */
export function RankCard<T>({
    title,
    nameHeader,
    rows,
    name,
    label,
    columns,
    empty,
    note,
    testId,
}: {
    title: string;
    nameHeader: string;
    rows: T[];
    /** The row's identity and filter text. */
    name: (row: T) => string;
    /** What is shown for it, when not the name itself. */
    label?: (row: T) => React.ReactNode;
    columns: RankColumn<T>[];
    empty?: string;
    note?: string;
    testId?: string;
}) {
    const t = useT();
    const locale = intlLocale(useLocale());
    const [all, setAll] = useState(false);
    const [q, setQ] = useState('');
    const needle = q.trim().toLocaleLowerCase(locale);
    const found = needle
        ? rows.filter((r) => name(r).toLocaleLowerCase(locale).includes(needle))
        : rows;
    const shown = all || needle ? found : found.slice(0, SHOWN);
    return (
        <Card data-testid={testId} className="min-w-0">
            <CardHeader className="flex items-center justify-between gap-3">
                <CardTitle className="text-sm">{title}</CardTitle>
                {rows.length > SHOWN && (
                    <Input
                        type="search"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder={t('google.common.filter')}
                        aria-label={`${title}: ${t('google.common.filter')}`}
                        className="h-7 w-36"
                    />
                )}
            </CardHeader>
            <CardContent className="grid gap-2">
                {rows.length === 0 ? (
                    <p className="py-4 text-sm text-muted-foreground">
                        {empty ?? t('google.common.none')}
                    </p>
                ) : (
                    <table className="w-full table-fixed text-sm">
                        <thead className="text-xs text-muted-foreground">
                            <tr>
                                <th className="pb-1.5 text-left font-medium">
                                    {nameHeader}
                                </th>
                                {columns.map((c) => (
                                    <th
                                        key={c.id}
                                        className={cn(
                                            'w-20 pb-1.5 pl-2 text-right align-bottom font-medium',
                                            c.wide && 'hidden sm:table-cell',
                                            c.className,
                                        )}
                                    >
                                        {c.header}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {shown.map((r) => (
                                <tr key={name(r)} className="border-t">
                                    <td
                                        className="truncate py-1.5"
                                        title={name(r)}
                                    >
                                        {label ? label(r) : name(r)}
                                    </td>
                                    {columns.map((c) => (
                                        <td
                                            key={c.id}
                                            className={cn(
                                                'py-1.5 pl-2 text-right tabular-nums',
                                                c.wide &&
                                                    'hidden sm:table-cell',
                                            )}
                                        >
                                            {c.value(r)}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
                {rows.length > 0 && shown.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                        {t('google.common.noMatch')}
                    </p>
                )}
                {!needle && rows.length > SHOWN && (
                    <Button
                        variant="ghost"
                        size="sm"
                        className="justify-self-start"
                        onClick={() => setAll(!all)}
                    >
                        {all
                            ? t('google.common.less')
                            : t('google.common.all', { count: rows.length })}
                    </Button>
                )}
                {note && (
                    <p className="text-xs text-muted-foreground">{note}</p>
                )}
            </CardContent>
        </Card>
    );
}
