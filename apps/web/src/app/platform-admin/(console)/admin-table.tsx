'use client';

import { useEffect, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { CalendarRange, Download, Inbox, Search, X } from 'lucide-react';
import { DataTable, type Column } from '@/components/data-table';
import type { ClientColumn } from '@/components/client-data-table';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { useT } from '@/i18n/client';
import { csvName, download, toCsv, type CsvValue } from '@/lib/csv';
import { cn } from '@/lib/utils';

/*
 * The admin panel's list toolkit: every list is the tenant
 * panel's DataTable (or ClientDataTable for short lists) with filters kept
 * in the URL, so the server renders the right page and a link shares it.
 */

/** A column with the value it exports to CSV. */
export type AdminColumn<T> = Column<T> & { csv?: (row: T) => CsvValue };

/** A ClientDataTable column with the value it exports to CSV. */
export type AdminClientColumn<T> = ClientColumn<T> & {
    csv?: (row: T) => CsvValue;
};

/** Changes URL parameters (dropping the page: a new filter starts over). */
export function useUrlParams() {
    const router = useRouter();
    const pathname = usePathname();
    const params = useSearchParams();
    const [pending, start] = useTransition();
    const set = (patch: Record<string, string | null | undefined>) =>
        start(() => {
            const p = new URLSearchParams(params.toString());
            for (const [k, v] of Object.entries(patch)) {
                if (v === null || v === undefined || v === '') p.delete(k);
                else p.set(k, v);
            }
            p.delete('page');
            p.delete('cursor');
            router.push(`${pathname}${p.size ? '?' + p : ''}`, {
                scroll: false,
            });
        });
    return { params, set, pending };
}

/** The search box of a list (URL parameter q, sent on Enter or pause). */
export function SearchBox({
    placeholder,
    param = 'q',
    className,
}: {
    placeholder: string;
    param?: string;
    className?: string;
}) {
    const { params, set } = useUrlParams();
    const current = params.get(param) ?? '';
    const [q, setQ] = useState(current);
    const [seen, setSeen] = useState(current);
    if (seen !== current) {
        setSeen(current);
        setQ(current);
    }
    useEffect(() => {
        if (q.trim() === current) return;
        const id = setTimeout(() => set({ [param]: q.trim() }), 450);
        return () => clearTimeout(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- set changes every render
    }, [q, current, param]);
    return (
        <form
            role="search"
            className={cn('relative min-w-48 flex-1 sm:max-w-80', className)}
            onSubmit={(e) => {
                e.preventDefault();
                set({ [param]: q.trim() });
            }}
        >
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
                type="search"
                name={param}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={placeholder}
                aria-label={placeholder}
                className="h-8 pl-8"
                data-search
            />
        </form>
    );
}

export type Chip = {
    value: string;
    label: string;
    count?: number;
    tone?: 'default' | 'good' | 'warn' | 'bad' | 'muted';
};

const TONES: Record<NonNullable<Chip['tone']>, string> = {
    default: 'bg-primary',
    good: 'bg-emerald-500',
    warn: 'bg-amber-500',
    bad: 'bg-red-500',
    muted: 'bg-muted-foreground/50',
};

/** Quick filters: one URL parameter, "all" clears it. */
export function StatusChips({
    param = 'status',
    chips,
    allLabel,
    allValue = '',
    fallback = '',
}: {
    param?: string;
    chips: Chip[];
    allLabel: string;
    /** The URL value of "all" ('' = no parameter). */
    allValue?: string;
    /** The value in effect without the parameter (an inbox's "open"). */
    fallback?: string;
}) {
    const { params, set } = useUrlParams();
    const current = params.get(param) ?? fallback;
    const chip = (value: string, label: string, c?: Chip) => {
        const on = current === value;
        return (
            <button
                key={value || 'all'}
                type="button"
                role="radio"
                aria-checked={on}
                data-testid={`chip-${param}-${value || 'all'}`}
                onClick={() =>
                    set({
                        [param]: value === fallback && !allValue ? null : value,
                    })
                }
                className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium whitespace-nowrap transition-colors',
                    on
                        ? 'border-primary/40 bg-primary/10 text-foreground'
                        : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
            >
                {c?.tone && (
                    <span
                        className={cn('size-1.5 rounded-full', TONES[c.tone])}
                    />
                )}
                {label}
                {c?.count !== undefined && (
                    <span className="rounded-full bg-muted px-1.5 text-[10px] tabular-nums">
                        {c.count}
                    </span>
                )}
            </button>
        );
    };
    return (
        <div
            role="radiogroup"
            className="flex max-w-full flex-wrap items-center gap-1.5"
        >
            {chip(allValue, allLabel)}
            {chips.map((c) => chip(c.value, c.label, c))}
        </div>
    );
}

/** A date range (URL parameters from and to, YYYY-MM-DD). */
export function DateRange({ label }: { label?: string }) {
    const t = useT();
    const { params, set } = useUrlParams();
    const from = params.get('from') ?? '';
    const to = params.get('to') ?? '';
    const active = from || to;
    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button
                    variant="outline"
                    size="sm"
                    className={cn(active && 'border-primary/40 bg-primary/5')}
                    data-testid="date-range"
                >
                    <CalendarRange />
                    {active
                        ? `${from || '…'} – ${to || '…'}`
                        : (label ?? t('admin.table.dates'))}
                </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="grid w-72 gap-3">
                <label className="grid gap-1 text-xs font-medium">
                    {t('admin.table.from')}
                    <DatePicker
                        value={from}
                        max={to || undefined}
                        onValueChange={(v) => set({ from: v })}
                    />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                    {t('admin.table.to')}
                    <DatePicker
                        value={to}
                        min={from || undefined}
                        onValueChange={(v) => set({ to: v })}
                    />
                </label>
                {active && (
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => set({ from: null, to: null })}
                    >
                        <X /> {t('admin.table.clearDates')}
                    </Button>
                )}
            </PopoverContent>
        </Popover>
    );
}

/** Clears every filter of the list. */
export function ClearFilters({ keys }: { keys: string[] }) {
    const t = useT();
    const { params, set } = useUrlParams();
    if (!keys.some((k) => params.get(k))) return null;
    return (
        <Button
            variant="ghost"
            size="sm"
            onClick={() => set(Object.fromEntries(keys.map((k) => [k, null])))}
        >
            <X /> {t('admin.table.clearFilters')}
        </Button>
    );
}

/** Exports rows with the columns' csv values. */
export function CsvButton<T>({
    rows,
    columns,
    name,
}: {
    rows: T[];
    columns: (AdminColumn<T> | AdminClientColumn<T>)[];
    name: string;
}) {
    const t = useT();
    const cols = columns.filter((c) => c.csv);
    if (cols.length === 0) return null;
    return (
        <Button
            variant="outline"
            size="sm"
            disabled={rows.length === 0}
            data-testid="csv-export"
            onClick={() =>
                download(
                    csvName(name),
                    toCsv(
                        cols.map((c) =>
                            typeof c.header === 'string' ? c.header : c.id,
                        ),
                        rows.map((r) => cols.map((c) => c.csv!(r))),
                    ),
                )
            }
        >
            <Download /> {t('admin.table.csv')}
        </Button>
    );
}

/** An empty list: icon, title and a hint. */
export function EmptyState({
    title,
    hint,
    icon,
    action,
}: {
    title: string;
    hint?: string;
    icon?: React.ReactNode;
    action?: React.ReactNode;
}) {
    return (
        <div
            className="flex flex-col items-center gap-2 px-6 py-14 text-center"
            data-testid="empty-state"
        >
            <span className="flex size-11 items-center justify-center rounded-2xl bg-muted text-muted-foreground [&_svg]:size-5">
                {icon ?? <Inbox />}
            </span>
            <p className="font-medium">{title}</p>
            {hint && (
                <p className="max-w-sm text-sm text-muted-foreground">{hint}</p>
            )}
            {action}
        </div>
    );
}

/**
 * A server-paged list: page, size and sort in the URL, the total from the
 * API (meta.total), CSV export of the page.
 */
export function ServerTable<T>({
    rows,
    total,
    page,
    pageSize,
    sort,
    columns,
    rowId,
    storageKey,
    toolbar,
    csvName: exportName,
    empty,
    rowTestId,
    onRowClick,
    rowActions,
    rowMenu,
    bulkActions,
    selectable = false,
}: {
    rows: T[];
    total: number;
    page: number;
    pageSize: number;
    sort?: string;
    columns: AdminColumn<T>[];
    rowId: (row: T) => string;
    storageKey: string;
    toolbar?: React.ReactNode;
    csvName?: string;
    empty: React.ReactNode;
    rowTestId?: string;
    onRowClick?: (row: T) => void;
    rowActions?: (row: T) => React.ReactNode;
    rowMenu?: React.ComponentProps<typeof DataTable<T>>['rowMenu'];
    bulkActions?: React.ComponentProps<typeof DataTable<T>>['bulkActions'];
    selectable?: boolean;
}) {
    return (
        <DataTable
            rows={rows}
            columns={columns}
            rowId={rowId}
            total={total}
            page={page}
            pageSize={pageSize}
            sort={sort}
            selectable={selectable}
            storageKey={`admin:${storageKey}`}
            toolbar={
                <>
                    {toolbar}
                    {exportName && (
                        <CsvButton
                            rows={rows}
                            columns={columns}
                            name={exportName}
                        />
                    )}
                </>
            }
            empty={empty}
            rowTestId={rowTestId}
            onRowClick={onRowClick}
            rowActions={rowActions}
            rowMenu={rowMenu}
            bulkActions={bulkActions}
        />
    );
}

/** A side drawer with a row's details. */
export function DetailSheet({
    open,
    onOpenChange,
    title,
    description,
    children,
    footer,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: React.ReactNode;
    description?: React.ReactNode;
    children: React.ReactNode;
    footer?: React.ReactNode;
}) {
    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent
                className="flex w-full flex-col gap-0 sm:max-w-lg"
                data-testid="detail-sheet"
            >
                <SheetHeader className="border-b">
                    <SheetTitle>{title}</SheetTitle>
                    {description && (
                        <SheetDescription>{description}</SheetDescription>
                    )}
                </SheetHeader>
                <div className="flex-1 space-y-5 overflow-y-auto p-4">
                    {children}
                </div>
                {footer && (
                    <div className="flex flex-wrap justify-end gap-2 border-t p-4">
                        {footer}
                    </div>
                )}
            </SheetContent>
        </Sheet>
    );
}

/** A row's details in a dialog: for short records read at a glance. */
export function DetailDialog({
    open,
    onOpenChange,
    title,
    description,
    children,
    footer,
}: React.ComponentProps<typeof DetailSheet>) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-xl"
                data-testid="detail-dialog"
                // The record itself, not its first action (a link is
                // skipped by the default, "end now" would get the focus).
                onOpenAutoFocus={(e) => {
                    e.preventDefault();
                    (e.currentTarget as HTMLElement).focus();
                }}
                {...(description ? {} : { 'aria-describedby': undefined })}
            >
                <DialogHeader className="pr-8">
                    <DialogTitle>{title}</DialogTitle>
                    {description && (
                        <DialogDescription>{description}</DialogDescription>
                    )}
                </DialogHeader>
                <div className="-mx-4 grid content-start gap-5 overflow-y-auto px-4 pb-1">
                    {children}
                </div>
                {footer && <DialogFooter>{footer}</DialogFooter>}
            </DialogContent>
        </Dialog>
    );
}

/** Label/value rows in a row's details. */
export function Facts({
    items,
}: {
    items: { label: string; value: React.ReactNode; mono?: boolean }[];
}) {
    return (
        <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-2 text-sm">
            {items.map((i) => (
                <div key={i.label} className="contents">
                    <dt className="text-muted-foreground">{i.label}</dt>
                    <dd
                        className={cn(
                            'min-w-0 break-words',
                            i.mono && 'font-mono text-xs',
                        )}
                    >
                        {i.value ?? '—'}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

/** A filter select bound to one URL parameter ("all" clears it). */
export function FilterSelect({
    param,
    label,
    options,
    testId,
    ariaLabel,
}: {
    param: string;
    /** The "all" option's text (and the accessible name by default). */
    label: string;
    options: { value: string; label: string }[];
    testId?: string;
    /** The accessible name when the "all" text does not name the filter. */
    ariaLabel?: string;
}) {
    const { params, set } = useUrlParams();
    return (
        <Select
            value={params.get(param) || 'all'}
            onValueChange={(v) => set({ [param]: v === 'all' ? null : v })}
        >
            <SelectTrigger
                size="sm"
                className="w-40"
                aria-label={ariaLabel ?? label}
                data-testid={testId}
            >
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="all">{label}</SelectItem>
                {options.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                        {o.label}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}
