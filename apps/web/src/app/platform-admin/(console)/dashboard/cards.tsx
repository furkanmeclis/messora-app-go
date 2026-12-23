'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
    ArrowDownRight,
    ArrowUpRight,
    ChevronRight,
    CloudOff,
    Minus,
} from 'lucide-react';
import { Segmented } from '@/components/ui/segmented';
import { useLocale, useNumbers, useT } from '@/i18n/client';
import { formatMoney } from '@/lib/billing';
import { change } from '@/lib/google';
import { cn } from '@/lib/utils';

/**
 * The cards of the admin dashboards. They take plain figures; the server
 * half (server.tsx) reads them, one read per card.
 */

/** Also the skeletons' heights, so nothing jumps when a card arrives. */
export const CARD_HEIGHT = 'min-h-72 lg:min-h-96';
export const KPI_HEIGHT = 'min-h-32';

/** What a number is: a count, or money in one currency. */
export type Unit = 'count' | 'USD' | 'TRY';

export function useUnit() {
    const { number } = useNumbers();
    const locale = useLocale();
    return (v: number, unit: Unit) =>
        unit === 'count' ? number(v) : formatMoney(v.toFixed(2), unit, locale);
}

/** The titled frame of a card. */
export function DashCard({
    title,
    icon,
    action,
    href,
    hrefLabel,
    className,
    testId,
    children,
}: {
    title: string;
    icon?: React.ReactNode;
    /** Beside the title (a choice of view). */
    action?: React.ReactNode;
    /** The page with the whole list. */
    href?: string;
    hrefLabel?: string;
    className?: string;
    testId?: string;
    children: React.ReactNode;
}) {
    return (
        <section
            className={cn(
                'flex min-w-0 flex-col gap-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10',
                CARD_HEIGHT,
                className,
            )}
            data-testid={testId}
        >
            <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <h2 className="flex min-w-0 items-center gap-2 text-sm font-medium [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground">
                    {icon}
                    {title}
                </h2>
                {action}
                {href && (
                    <Link
                        href={href}
                        className="inline-flex items-center gap-0.5 rounded text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                        {hrefLabel}
                        <ChevronRight aria-hidden className="size-3.5" />
                    </Link>
                )}
            </div>
            {children}
        </section>
    );
}

/** A quiet line in the middle of a card that has nothing to show. */
export function CardEmpty({ children }: { children: React.ReactNode }) {
    return (
        <p className="flex flex-1 items-center justify-center px-6 text-center text-sm text-muted-foreground">
            {children}
        </p>
    );
}

export function LoadFailed({ className }: { className?: string }) {
    const t = useT();
    return (
        <div
            role="status"
            className={cn(
                'flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground',
                className,
            )}
            data-testid="card-failed"
        >
            <CloudOff aria-hidden className="size-5" />
            {t('dashboard.failed')}
        </div>
    );
}

/** How a figure moved, green for good news and red for bad. */
export function Change({
    now,
    before,
    lowerIsBetter = false,
}: {
    now: number;
    before: number;
    lowerIsBetter?: boolean;
}) {
    const { percent } = useNumbers();
    const c = change(now, before);
    if (c === null) return null;
    const flat = Math.abs(c) < 0.001;
    const good = c > 0 !== lowerIsBetter;
    const Icon = flat ? Minus : c > 0 ? ArrowUpRight : ArrowDownRight;
    return (
        <span
            className={cn(
                'inline-flex items-center gap-0.5 text-xs font-medium whitespace-nowrap tabular-nums',
                flat
                    ? 'text-muted-foreground'
                    : good
                      ? 'text-success'
                      : 'text-destructive',
            )}
            data-tone={flat ? 'neutral' : good ? 'good' : 'bad'}
        >
            <Icon aria-hidden className="size-3.5" />
            {c > 0 && !flat ? '+' : ''}
            {percent(c, Math.abs(c) >= 0.1 ? 0 : 1)}
        </span>
    );
}

export type KpiItem = {
    id: string;
    label: string;
    icon: React.ReactNode;
    value: number;
    unit: Unit;
    /** Absent: a figure of now, with nothing to compare. */
    previous?: number;
    lowerIsBetter?: boolean;
    note?: string;
    href?: string;
    tone?: 'warning';
};

const COLUMNS: Record<number, string> = {
    2: 'xl:grid-cols-2',
    3: 'xl:grid-cols-3',
    4: 'xl:grid-cols-4',
    5: 'xl:grid-cols-5',
    6: 'xl:grid-cols-6',
};

/** The row of headline figures; the first one carries the brand stripe. */
export function KpiStrip({
    items,
    compare = false,
    stripe = true,
    testId,
}: {
    items: KpiItem[];
    compare?: boolean;
    stripe?: boolean;
    testId?: string;
}) {
    const t = useT();
    const format = useUnit();
    return (
        <div
            className={cn(
                'grid grid-cols-2 gap-3 md:grid-cols-3',
                COLUMNS[items.length],
            )}
            data-testid={testId}
        >
            {items.map((k, i) => {
                const body = (
                    <>
                        <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground [&_svg]:size-3.5 [&_svg]:shrink-0">
                            {k.icon}
                            <span className="truncate" title={k.label}>
                                {k.label}
                            </span>
                        </span>
                        <span
                            className={cn(
                                'text-xl leading-tight font-semibold tracking-tight break-words tabular-nums sm:text-2xl',
                                k.tone === 'warning' && 'text-warning',
                            )}
                            data-testid="value"
                        >
                            {format(k.value, k.unit)}
                        </span>
                        {compare && k.previous !== undefined && (
                            <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground tabular-nums">
                                <Change
                                    now={k.value}
                                    before={k.previous}
                                    lowerIsBetter={k.lowerIsBetter}
                                />
                                {k.previous > 0
                                    ? t('dashboard.before', {
                                          value: format(k.previous, k.unit),
                                      })
                                    : t('dashboard.noBefore')}
                            </span>
                        )}
                        {k.note && (
                            <span className="text-xs text-muted-foreground tabular-nums">
                                {k.note}
                            </span>
                        )}
                    </>
                );
                const cls = cn(
                    'relative flex min-w-0 flex-col gap-1.5 overflow-hidden rounded-xl bg-card p-4 ring-1 ring-foreground/10',
                    compare && KPI_HEIGHT,
                    stripe &&
                        i === 0 &&
                        'before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:bg-primary',
                    // An odd last one does not leave a hole on phones.
                    items.length % 2 === 1 &&
                        i === items.length - 1 &&
                        'col-span-2 md:col-span-1',
                );
                return k.href ? (
                    <Link
                        key={k.id}
                        href={k.href}
                        className={cn(
                            cls,
                            'transition-shadow outline-none hover:ring-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50',
                        )}
                        data-testid={`kpi-${k.id}`}
                    >
                        {body}
                    </Link>
                ) : (
                    <div key={k.id} className={cls} data-testid={`kpi-${k.id}`}>
                        {body}
                    </div>
                );
            })}
        </div>
    );
}

/** One of several views of a card (a currency, a figure), or just the one. */
export function useView<V extends { id: string; label: string }>(
    views: V[],
    label: string,
): { view: V | undefined; picker: React.ReactNode } {
    const [id, setId] = useState(views[0]?.id ?? '');
    const view = views.find((v) => v.id === id) ?? views[0];
    return {
        view,
        picker:
            views.length > 1 ? (
                <Segmented
                    aria-label={label}
                    options={views.map((v) => ({
                        value: v.id,
                        label: v.label,
                        testId: `view-${v.id}`,
                    }))}
                    value={view?.id}
                    onValueChange={setId}
                    className="[&_button]:h-7 [&_button]:px-2.5 [&_button]:text-xs"
                />
            ) : null,
    };
}

export type RankedRow = {
    id: string;
    label: string;
    value: number;
    previous?: number;
    note?: string;
    href?: string;
};
export type RankedView = {
    id: string;
    label: string;
    unit: Unit;
    rows: RankedRow[];
};

/** The largest first, each with a bar against the first one. */
export function RankedCard({
    title,
    icon,
    views,
    compare,
    empty,
    testId,
}: {
    title: string;
    icon?: React.ReactNode;
    views: RankedView[];
    compare: boolean;
    empty: string;
    testId?: string;
}) {
    const format = useUnit();
    const { view, picker } = useView(views, title);
    const max = Math.max(1, ...(view?.rows ?? []).map((r) => r.value));
    return (
        <DashCard title={title} icon={icon} action={picker} testId={testId}>
            {!view || view.rows.length === 0 ? (
                <CardEmpty>{empty}</CardEmpty>
            ) : (
                <ol className="grid gap-1">
                    {view.rows.map((r) => {
                        const body = (
                            <>
                                <span className="flex items-center justify-between gap-3">
                                    <span
                                        className="min-w-0 truncate"
                                        title={r.label}
                                    >
                                        {r.label}
                                    </span>
                                    <span className="flex shrink-0 items-center gap-1.5 font-medium tabular-nums">
                                        {compare &&
                                            r.previous !== undefined && (
                                                <Change
                                                    now={r.value}
                                                    before={r.previous}
                                                />
                                            )}
                                        {format(r.value, view.unit)}
                                    </span>
                                </span>
                                <span
                                    aria-hidden
                                    className="h-1 overflow-hidden rounded-full bg-muted"
                                >
                                    <span
                                        className="block h-full rounded-full bg-chart-1"
                                        style={{
                                            width: `${(r.value / max) * 100}%`,
                                        }}
                                    />
                                </span>
                                {r.note && (
                                    <span className="text-xs text-muted-foreground">
                                        {r.note}
                                    </span>
                                )}
                            </>
                        );
                        const cls =
                            '-mx-2 grid gap-1 rounded-lg px-2 py-1.5 text-sm';
                        return (
                            <li key={r.id} className="grid min-w-0">
                                {r.href ? (
                                    <Link
                                        href={r.href}
                                        className={cn(
                                            cls,
                                            'transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50',
                                        )}
                                    >
                                        {body}
                                    </Link>
                                ) : (
                                    <div className={cls}>{body}</div>
                                )}
                            </li>
                        );
                    })}
                </ol>
            )}
        </DashCard>
    );
}
