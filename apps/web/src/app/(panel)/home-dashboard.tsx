'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
    ArrowDownRight,
    ArrowUpRight,
    BookOpenCheck,
    Bot,
    CalendarDays,
    ChartColumn,
    ChartPie,
    CheckCheck,
    ChevronDown,
    Inbox,
    Megaphone,
    Minus,
    RotateCw,
    Send,
    Timer,
    Users,
    type LucideIcon,
} from 'lucide-react';
import {
    Bar,
    CartesianGrid,
    Cell,
    ComposedChart,
    Line,
    Pie,
    PieChart,
    XAxis,
    YAxis,
} from 'recharts';
import { Button } from '@/components/ui/button';
import {
    ChartContainer,
    ChartTooltip,
    ChartTooltipContent,
} from '@/components/ui/chart';
import { RangeCalendar } from '@/components/ui/date-picker';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useLocale, useNumbers, useT } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';
import {
    PRESETS,
    previousRange,
    presetRange,
    topSlices,
    trendPoints,
    type Dashboard,
    type DashboardCard,
    type DayRange,
    type Period,
    type Preset,
    type TrendPoint,
} from '@/lib/dashboard';
import { figureView, homeFigures, type HomeFigureKey } from '@/lib/home';
import { cn } from '@/lib/utils';
import { formatDuration } from './campaigns/campaign-ui';

// The parts of the home's dashboard (home-client.tsx owns the period and
// the live updates). Every card reads its own part of GET /ops/dashboard,
// so a slow figure never holds the others back.

/** What a card needs to load itself. */
export type CardQuery = {
    period: Period;
    timezone: string;
    /** Grows when something changed: read again, without a skeleton. */
    revision: number;
};

type Loaded<K extends DashboardCard> =
    | { state: 'loading' }
    | { state: 'failed'; retry: () => void }
    | { state: 'ready'; data: Dashboard[K] };

function useCard<K extends DashboardCard>(
    card: K,
    { period, timezone, revision }: CardQuery,
): Loaded<K> {
    const query = new URLSearchParams({
        from: period.from,
        to: period.to,
        tz: timezone,
        cards: card,
    }).toString();
    const [attempt, setAttempt] = useState(0);
    const [got, setGot] = useState<{
        query: string;
        data?: Dashboard[K];
        failed?: boolean;
    }>({ query: '' });
    useEffect(() => {
        const abort = new AbortController();
        fetch(`/bff/dashboard?${query}`, { signal: abort.signal })
            .then(async (r) => {
                if (!r.ok) throw new Error(String(r.status));
                const body = (await r.json()) as { data: Dashboard };
                setGot({ query, data: body.data[card] });
            })
            .catch(() => {
                if (abort.signal.aborted) return;
                // A failed refresh keeps the figures already shown.
                setGot((g) =>
                    g.query === query && !g.failed
                        ? g
                        : { query, failed: true },
                );
            });
        return () => abort.abort();
    }, [card, query, revision, attempt]);
    if (got.query !== query) return { state: 'loading' };
    if (got.failed)
        return {
            state: 'failed',
            retry: () => {
                setGot({ query: '' });
                setAttempt((n) => n + 1);
            },
        };
    return { state: 'ready', data: got.data as Dashboard[K] };
}

function useDays() {
    const locale = intlLocale(useLocale());
    const at = (day: string) => new Date(`${day}T12:00:00Z`);
    const range = new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
    });
    const short = new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
    });
    // Not formatRange: Node and the browsers put different spaces around the
    // dash, which breaks hydration.
    return {
        range: (r: DayRange) =>
            r.from === r.to
                ? range.format(at(r.from))
                : `${(r.from.slice(0, 4) === r.to.slice(0, 4) ? short : range).format(at(r.from))} – ${range.format(at(r.to))}`,
        short: (r: DayRange) =>
            r.from === r.to
                ? short.format(at(r.from))
                : `${short.format(at(r.from))} – ${short.format(at(r.to))}`,
    };
}

/** The chosen days, with the days they are compared with. */
export function PeriodLine({ period }: { period: Period }) {
    const t = useT();
    const days = useDays();
    return (
        <p
            className="mt-1 text-sm text-muted-foreground tabular-nums"
            data-testid="home-period"
        >
            {days.range(period)}
            {period.compare && (
                <>
                    {' · '}
                    {t('overview.home.dashboard.versus', {
                        range: days.range(previousRange(period)),
                    })}
                </>
            )}
        </p>
    );
}

/** The period (a preset or two days on the calendar) and the comparison. */
export function PeriodBar({
    period,
    today,
    onChange,
}: {
    period: Period;
    today: string;
    onChange: (p: {
        preset: Preset | null;
        range: DayRange;
        compare: boolean;
    }) => void;
}) {
    const t = useT();
    const days = useDays();
    const [open, setOpen] = useState(false);
    const { preset, compare } = period;
    const range = { from: period.from, to: period.to };
    return (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>
                    <Button
                        variant="outline"
                        aria-label={t('overview.home.dashboard.period')}
                        data-testid="period-open"
                    >
                        <CalendarDays className="text-muted-foreground" />
                        {preset
                            ? t(`overview.home.dashboard.presets.${preset}`)
                            : days.short(range)}
                        <ChevronDown className="text-muted-foreground" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent
                    align="end"
                    collisionPadding={8}
                    className="flex w-auto max-w-[calc(100vw-1rem)] flex-col gap-3 sm:flex-row"
                >
                    <div
                        role="group"
                        aria-label={t('overview.home.dashboard.period')}
                        className="grid shrink-0 grid-cols-2 gap-1 sm:flex sm:w-36 sm:flex-col"
                    >
                        {PRESETS.map((p) => (
                            <button
                                key={p}
                                type="button"
                                aria-pressed={p === preset}
                                data-testid={`period-${p}`}
                                className="rounded-md px-2.5 py-1.5 text-left text-sm transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-primary/10 aria-pressed:font-medium aria-pressed:text-primary"
                                onClick={() => {
                                    onChange({
                                        preset: p,
                                        range: presetRange(p, today),
                                        compare,
                                    });
                                    setOpen(false);
                                }}
                            >
                                {t(`overview.home.dashboard.presets.${p}`)}
                            </button>
                        ))}
                    </div>
                    <div className="border-t pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3">
                        <RangeCalendar
                            from={period.from}
                            to={period.to}
                            max={today}
                            onChange={(from, to) => {
                                onChange({
                                    preset: null,
                                    range: { from, to },
                                    compare,
                                });
                                setOpen(false);
                            }}
                        />
                        <p className="mt-2 text-xs text-muted-foreground">
                            {t('overview.home.dashboard.customHint')}
                        </p>
                    </div>
                </PopoverContent>
            </Popover>
            <label className="flex items-center gap-2 text-sm">
                <Switch
                    size="sm"
                    checked={compare}
                    data-testid="period-compare"
                    onCheckedChange={(on) =>
                        onChange({ preset, range, compare: on })
                    }
                />
                {t('overview.home.dashboard.compare')}
            </label>
        </div>
    );
}

const FIGURE_ICON: Record<HomeFigureKey, LucideIcon> = {
    inbound: Inbox,
    outbound: Send,
    firstResponse: Timer,
    closed: CheckCheck,
    aiOnly: Bot,
    campaignSent: Megaphone,
    readRate: BookOpenCheck,
};

const FIGURE_LABEL = {
    inbound: 'overview.home.dashboard.inbound',
    outbound: 'overview.home.dashboard.outbound',
    firstResponse: 'overview.home.figures.firstResponse',
    closed: 'overview.home.figures.closed',
    aiOnly: 'overview.home.figures.aiOnly',
    campaignSent: 'overview.home.figures.campaignSent',
    readRate: 'overview.home.figures.readRate',
} as const;

const STRIP =
    'grid grid-cols-2 gap-3 @2xl:grid-cols-3 @5xl:auto-cols-fr @5xl:grid-flow-col @5xl:grid-cols-none';

/** The figures in a row, each against the period before. */
export function FigureStrip(q: CardQuery) {
    const t = useT();
    const numbers = useNumbers();
    const card = useCard('figures', q);
    if (card.state === 'loading')
        return (
            <div className={STRIP} aria-busy>
                {Array.from({ length: 6 }, (_, i) => (
                    <Skeleton key={i} className="h-31 rounded-xl" />
                ))}
            </div>
        );
    if (card.state === 'failed')
        return (
            <div className="flex h-31 rounded-xl bg-card ring-1 ring-foreground/10">
                <Failed onRetry={card.retry} />
            </div>
        );
    const figures = homeFigures(card.data);
    if (!figures.length)
        return (
            <div className="flex h-31 rounded-xl bg-card ring-1 ring-foreground/10">
                <Nothing icon={ChartColumn} />
            </div>
        );
    const duration = (sec: number) => formatDuration(t, sec);
    return (
        <div className={STRIP}>
            {figures.map((f, i) => {
                const Icon = FIGURE_ICON[f.key];
                const view = figureView(f, t, numbers, duration);
                const before = figureView(
                    { ...f, value: f.previous },
                    t,
                    numbers,
                    duration,
                ).value;
                const Arrow =
                    view.direction === 'up'
                        ? ArrowUpRight
                        : view.direction === 'down'
                          ? ArrowDownRight
                          : Minus;
                // Nothing measured in one of the two: no change to speak of.
                const change =
                    f.noValue || f.noPrevious ? undefined : view.change;
                return (
                    <div
                        key={f.key}
                        className="relative flex h-31 min-w-0 flex-col overflow-hidden rounded-xl bg-card p-4 ring-1 ring-foreground/10 last:odd:col-span-2 @2xl:last:odd:col-span-1"
                        data-testid="trend-figure"
                        data-figure={f.key}
                        data-tone={change ? view.tone : 'neutral'}
                    >
                        {i === 0 && (
                            <span
                                aria-hidden
                                className="absolute inset-x-0 top-0 h-0.5 bg-primary"
                            />
                        )}
                        <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                            <Icon aria-hidden className="size-3.5 shrink-0" />
                            <span
                                className="line-clamp-2 leading-tight"
                                title={t(FIGURE_LABEL[f.key])}
                            >
                                {t(FIGURE_LABEL[f.key])}
                            </span>
                        </span>
                        <span className="mt-1.5 truncate text-2xl leading-tight font-semibold tracking-tight tabular-nums">
                            {f.noValue ? '—' : view.value}
                        </span>
                        {q.period.compare && (
                            <span className="mt-auto flex min-w-0 flex-col text-xs tabular-nums">
                                {change && (
                                    <span
                                        className={cn(
                                            'flex min-w-0 items-center gap-1 font-medium',
                                            view.tone === 'good' &&
                                                'text-success',
                                            view.tone === 'bad' &&
                                                'text-destructive',
                                            view.tone === 'neutral' &&
                                                'text-muted-foreground',
                                        )}
                                    >
                                        <Arrow
                                            aria-hidden
                                            className="size-3.5 shrink-0"
                                        />
                                        <span className="truncate">
                                            {change}
                                        </span>
                                    </span>
                                )}
                                <span className="truncate text-muted-foreground">
                                    {f.noPrevious
                                        ? t(
                                              'overview.home.dashboard.noneBefore',
                                          )
                                        : t('overview.home.dashboard.before', {
                                              value: before,
                                          })}
                                </span>
                            </span>
                        )}
                    </div>
                );
            })}
        </div>
    );
}

function Nothing({ icon: Icon }: { icon: LucideIcon }) {
    const t = useT();
    return (
        <div className="flex flex-1 flex-col items-center justify-center gap-1 p-4 text-center text-sm">
            <Icon aria-hidden className="mb-1 size-5 text-muted-foreground" />
            <p className="font-medium">{t('overview.home.dashboard.empty')}</p>
            <p className="text-muted-foreground">
                {t('overview.home.dashboard.emptyHint')}
            </p>
        </div>
    );
}

function Failed({ onRetry }: { onRetry: () => void }) {
    const t = useT();
    return (
        <div
            role="alert"
            className="flex flex-1 flex-col items-center justify-center gap-2 p-4 text-center text-sm"
        >
            <p className="font-medium">{t('overview.home.dashboard.failed')}</p>
            <Button size="sm" variant="outline" onClick={onRetry}>
                <RotateCw /> {t('overview.home.dashboard.retry')}
            </Button>
        </div>
    );
}

/** A card with a title; its body has one height, loading or not. */
function Panel({
    icon: Icon,
    title,
    action,
    className,
    testId,
    card,
    empty,
    height = 'min-h-70',
    children,
}: {
    icon: LucideIcon;
    title: string;
    action?: React.ReactNode;
    className?: string;
    testId: string;
    card: { state: 'loading' } | { state: 'failed'; retry: () => void } | null;
    empty: boolean;
    height?: string;
    children: React.ReactNode;
}) {
    return (
        <section
            aria-label={title}
            aria-busy={card?.state === 'loading' || undefined}
            className={cn(
                'flex min-w-0 flex-col rounded-xl bg-card ring-1 ring-foreground/10',
                className,
            )}
            data-testid={testId}
        >
            <div className="flex min-h-13 flex-wrap items-center justify-between gap-2 px-4 pt-3">
                <h2 className="flex min-w-0 items-center gap-2 font-medium">
                    <Icon
                        aria-hidden
                        className="size-4 shrink-0 text-muted-foreground"
                    />
                    <span className="truncate">{title}</span>
                </h2>
                {action}
            </div>
            <div className={cn('flex flex-1 flex-col p-4 pt-2', height)}>
                {card?.state === 'loading' ? (
                    <Skeleton className="w-full flex-1" />
                ) : card?.state === 'failed' ? (
                    <Failed onRetry={card.retry} />
                ) : empty ? (
                    <Nothing icon={Icon} />
                ) : (
                    children
                )}
            </div>
        </section>
    );
}

/** Loading and failure as the panel shows them; null when there is data. */
const waitingFor = <K extends DashboardCard>(c: Loaded<K>) =>
    c.state === 'ready' ? null : c;

/** Messages per day (per week in a long range), with the period before. */
export function TrendCard({
    className,
    ...q
}: CardQuery & { className?: string }) {
    const t = useT();
    const { number } = useNumbers();
    const days = useDays();
    const locale = intlLocale(useLocale());
    const card = useCard('days', q);
    const [of, setOf] = useState<'inbound' | 'outbound'>('inbound');
    const list = (card.state === 'ready' && card.data) || [];
    const points = trendPoints(list, of);
    const { compare } = q.period;
    const compact = new Intl.NumberFormat(locale, {
        notation: 'compact',
        maximumFractionDigits: 1,
    });
    const weekly = points.length < list.length;
    const label = {
        value: t('overview.home.dashboard.current'),
        previous: t('overview.home.dashboard.previous'),
    };
    return (
        <Panel
            icon={ChartColumn}
            title={t('overview.home.dashboard.trend')}
            testId="home-trend"
            className={className}
            height="min-h-88"
            card={waitingFor(card)}
            empty={list.every(
                (d) =>
                    !d.inbound &&
                    !d.outbound &&
                    !(compare && (d.previous_inbound || d.previous_outbound)),
            )}
            action={
                <Segmented
                    aria-label={t('overview.home.dashboard.trend')}
                    value={of}
                    onValueChange={setOf}
                    options={[
                        {
                            value: 'inbound',
                            label: t('overview.home.dashboard.inbound'),
                        },
                        {
                            value: 'outbound',
                            label: t('overview.home.dashboard.outbound'),
                        },
                    ]}
                />
            }
        >
            <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {compare && (
                    <>
                        <span className="flex items-center gap-1.5">
                            <span
                                aria-hidden
                                className="size-2.5 rounded-[3px] bg-primary"
                            />
                            {label.value}
                        </span>
                        <span className="flex items-center gap-1.5">
                            <span
                                aria-hidden
                                className="h-0.5 w-3.5 rounded-full bg-muted-foreground"
                            />
                            {label.previous}
                        </span>
                    </>
                )}
                {weekly && <span>{t('overview.home.dashboard.weekly')}</span>}
            </div>
            <ChartContainer
                config={{
                    value: { label: label.value, color: 'var(--primary)' },
                    previous: {
                        label: label.previous,
                        color: 'var(--muted-foreground)',
                    },
                }}
                className="aspect-auto h-64 w-full"
                role="img"
                aria-label={t('overview.home.dashboard.trend')}
            >
                <ComposedChart
                    data={points}
                    margin={{ left: 0, right: 4, top: 8 }}
                    accessibilityLayer={false}
                >
                    <CartesianGrid vertical={false} />
                    <XAxis
                        dataKey="from"
                        tickLine={false}
                        axisLine={false}
                        minTickGap={28}
                        tickFormatter={(d: string) =>
                            days.short({ from: d, to: d })
                        }
                    />
                    <YAxis
                        tickLine={false}
                        axisLine={false}
                        width={44}
                        allowDecimals={false}
                        tickFormatter={(v: number) => compact.format(v)}
                    />
                    <ChartTooltip
                        content={
                            <ChartTooltipContent
                                indicator="line"
                                labelFormatter={(_, items) => {
                                    const p = items[0]?.payload as
                                        TrendPoint | undefined;
                                    return p ? days.short(p) : null;
                                }}
                            />
                        }
                    />
                    <Bar
                        dataKey="value"
                        fill="var(--color-value)"
                        maxBarSize={24}
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={false}
                    />
                    {compare && (
                        <Line
                            dataKey="previous"
                            type="linear"
                            stroke="var(--color-previous)"
                            strokeWidth={2}
                            dot={
                                points.length === 1
                                    ? { r: 4, fill: 'var(--color-previous)' }
                                    : false
                            }
                            isAnimationActive={false}
                        />
                    )}
                </ComposedChart>
            </ChartContainer>
            <details className="mt-1 text-xs">
                <summary className="w-fit cursor-pointer text-muted-foreground hover:text-foreground">
                    {t('overview.home.dashboard.table')}
                </summary>
                <div className="mt-2 max-h-56 overflow-auto">
                    <table className="w-full tabular-nums">
                        <thead className="text-muted-foreground">
                            <tr>
                                <th className="py-1 text-left font-medium">
                                    {t('overview.home.dashboard.day')}
                                </th>
                                <th className="py-1 text-right font-medium">
                                    {label.value}
                                </th>
                                {compare && (
                                    <th className="py-1 text-right font-medium">
                                        {label.previous}
                                    </th>
                                )}
                            </tr>
                        </thead>
                        <tbody>
                            {points.map((p) => (
                                <tr key={p.from} className="border-t">
                                    <td className="py-1">{days.short(p)}</td>
                                    <td className="py-1 text-right">
                                        {number(p.value)}
                                    </td>
                                    {compare && (
                                        <td className="py-1 text-right">
                                            {number(p.previous)}
                                        </td>
                                    )}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </details>
        </Panel>
    );
}

/** How many numbers get a slice of their own. */
const SLICES = 4;

/** Messages by the workspace's number, as a ring and a list. */
export function NumbersCard(q: CardQuery) {
    const t = useT();
    const { number, percent } = useNumbers();
    const card = useCard('numbers', q);
    const slices = topSlices(
        ((card.state === 'ready' && card.data) || []).map((n) => ({
            id: n.phone_number_id,
            label: n.verified_name || n.display_phone_number,
            value: n.inbound + n.outbound,
        })),
        SLICES,
        t('overview.home.dashboard.others'),
    );
    const total = slices.reduce((n, s) => n + s.value, 0);
    // A number keeps its colour and place while the period changes; only
    // the list is ordered by size.
    const ring = slices
        .filter((s) => s.id !== 'rest')
        .sort((a, b) => a.id.localeCompare(b.id))
        .concat(slices.filter((s) => s.id === 'rest'))
        .map((s, i) => ({
            ...s,
            fill:
                s.id === 'rest'
                    ? 'var(--muted-foreground)'
                    : `var(--series-${i + 1})`,
        }));
    const colour = new Map(ring.map((s) => [s.id, s.fill]));
    // One number is no breakdown: the figures above say it all.
    if (card.state === 'ready' && slices.length === 1) return null;
    return (
        <Panel
            icon={ChartPie}
            title={t('overview.home.dashboard.channels')}
            testId="home-numbers"
            card={waitingFor(card)}
            empty={total === 0}
        >
            <div className="relative mx-auto h-36 w-36">
                <ChartContainer
                    config={Object.fromEntries(
                        ring.map((s) => [
                            s.id,
                            { label: s.label, color: s.fill },
                        ]),
                    )}
                    className="aspect-square h-36"
                    role="img"
                    aria-label={t('overview.home.dashboard.channels')}
                >
                    <PieChart accessibilityLayer={false}>
                        <ChartTooltip
                            wrapperStyle={{ zIndex: 1 }}
                            content={
                                <ChartTooltipContent nameKey="id" hideLabel />
                            }
                        />
                        <Pie
                            rootTabIndex={-1}
                            data={ring}
                            dataKey="value"
                            nameKey="id"
                            innerRadius={52}
                            outerRadius={70}
                            startAngle={90}
                            endAngle={-270}
                            stroke="var(--card)"
                            strokeWidth={ring.length > 1 ? 2 : 0}
                            isAnimationActive={false}
                        >
                            {ring.map((s) => (
                                <Cell key={s.id} fill={s.fill} />
                            ))}
                        </Pie>
                    </PieChart>
                </ChartContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-xl font-semibold tracking-tight">
                        {number(total)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                        {t('overview.home.dashboard.messages', {
                            count: total,
                        })}
                    </span>
                </div>
            </div>
            <ul className="mt-3 space-y-1.5 text-sm">
                {slices.map((s) => (
                    <li key={s.id} className="flex items-center gap-2">
                        <span
                            aria-hidden
                            className="size-2.5 shrink-0 rounded-[3px]"
                            style={{ background: colour.get(s.id) }}
                        />
                        <span className="min-w-0 flex-1 truncate">
                            {s.label}
                        </span>
                        <span className="tabular-nums">{number(s.value)}</span>
                        <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">
                            {percent(s.value / total, 0)}
                        </span>
                    </li>
                ))}
            </ul>
        </Panel>
    );
}

type Ranked = {
    id: string;
    name: string;
    value: number;
    line: string;
    href?: string;
};

function RankedList({ rows }: { rows: Ranked[] }) {
    const { number } = useNumbers();
    const max = Math.max(1, ...rows.map((r) => r.value));
    return (
        <ol className="space-y-3 text-sm">
            {rows.map((r) => (
                <li key={r.id}>
                    <div className="flex items-baseline justify-between gap-3">
                        {r.href ? (
                            <Link
                                href={r.href}
                                className="min-w-0 truncate font-medium hover:underline"
                            >
                                {r.name}
                            </Link>
                        ) : (
                            <span className="min-w-0 truncate font-medium">
                                {r.name}
                            </span>
                        )}
                        <span className="tabular-nums">{number(r.value)}</span>
                    </div>
                    <span
                        aria-hidden
                        className="mt-1 block h-1.5 rounded-r-full bg-primary"
                        style={{ width: `${(r.value / max) * 100}%` }}
                    />
                    <p className="mt-0.5 truncate text-xs text-muted-foreground tabular-nums">
                        {r.line}
                    </p>
                </li>
            ))}
        </ol>
    );
}

/** The campaigns that sent the most. */
export function CampaignsCard(q: CardQuery) {
    const t = useT();
    const { percent } = useNumbers();
    const card = useCard('campaigns', q);
    const rows = ((card.state === 'ready' && card.data) || []).map((c) => ({
        id: c.id,
        name: c.name,
        href: `/campaigns/${c.id}`,
        value: c.sent,
        line: t('overview.home.dashboard.campaignLine', {
            rate: percent(c.delivered ? c.read / c.delivered : 0, 0),
        }),
    }));
    return (
        <Panel
            icon={Megaphone}
            title={t('overview.home.dashboard.campaigns')}
            testId="home-campaigns"
            // Fills the row when the card by number is left out.
            className="@5xl:[&:nth-child(4)]:col-span-2"
            card={waitingFor(card)}
            empty={!rows.length}
        >
            <RankedList rows={rows} />
        </Panel>
    );
}

/** The members who answered the most. */
export function PeopleCard(q: CardQuery) {
    const t = useT();
    const { number } = useNumbers();
    const card = useCard('people', q);
    const rows = ((card.state === 'ready' && card.data) || []).map((p) => ({
        id: p.user_id,
        name: p.name,
        value: p.messages,
        line: t('overview.home.dashboard.peopleLine', {
            conversations: number(p.conversations),
            count: p.conversations,
        }),
    }));
    return (
        <Panel
            icon={Users}
            title={t('overview.home.dashboard.people')}
            testId="home-people"
            card={waitingFor(card)}
            empty={!rows.length}
        >
            <RankedList rows={rows} />
        </Panel>
    );
}
