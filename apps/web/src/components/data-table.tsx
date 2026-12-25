'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    Columns3,
    Loader2,
    Rows3,
    Rows4,
    X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Segmented } from '@/components/ui/segmented';
import { useLocale, useT } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';
import { pageNumbers } from '@/lib/paging';
import { cn } from '@/lib/utils';
import { emptyBody, TableNoMatch } from '@/components/table-empty';
import { useContextMenu, type MenuGroup } from '@/components/context-menu';
import { CheckSquare, Square as SquareIcon } from 'lucide-react';

export type Column<T> = {
    id: string;
    header: React.ReactNode;
    cell: (row: T) => React.ReactNode;
    /** Value of the "sort" URL parameter for ascending / descending order. */
    sort?: { asc: string; desc: string };
    className?: string;
    /** May be hidden from the column menu (default true). */
    hideable?: boolean;
    defaultHidden?: boolean;
};

/**
 * What is selected: explicit ids, or every item matching the current
 * filter except some.
 */
export type Selection =
    | { mode: 'ids'; ids: string[] }
    | { mode: 'all'; exclude: string[]; total: number };

export function selectionCount(s: Selection) {
    return s.mode === 'ids' ? s.ids.length : s.total - s.exclude.length;
}

const PAGE_SIZES = [25, 50, 100, 200];

function withoutPage(query: string) {
    const p = new URLSearchParams(query);
    p.delete('page');
    p.delete('limit');
    return p.toString();
}

/** Brings a highlighted row into view once it is rendered. */
function scrollToRow(el: HTMLTableRowElement | null) {
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

/**
 * Whether a click was on the row itself. React also hands the row the clicks
 * inside dialogs opened from it, which are elsewhere on the page, and radio
 * groups, checkboxes and switches click a hidden input.
 */
function isRowClick(e: React.MouseEvent<HTMLElement>) {
    const target = e.target as HTMLElement;
    return (
        // The later clicks of a double or triple click began elsewhere, e.g.
        // on the button of a dialog that has just closed over this row.
        e.detail < 2 &&
        e.currentTarget.contains(target) &&
        !target.closest(
            'a,button,input,label,select,textarea,[role="checkbox"],[role="menuitem"]',
        )
    );
}

/**
 * A list with selection (shift-click ranges, whole page, everything that
 * matches), sorting, column visibility, density and numbered pages. Page,
 * size and sort live in the URL so the server renders the right page.
 */
export function DataTable<T>({
    rows,
    columns,
    rowId,
    total,
    page,
    pageSize,
    sort,
    selectable = true,
    bulkActions,
    rowActions,
    onRowClick,
    empty,
    filtered = false,
    onClearFilters,
    storageKey,
    rowTestId,
    rowLabel,
    rowMenu,
    onNavigate,
    toolbar,
    more = false,
    loading = false,
    selectionKey,
    highlightId,
}: {
    rows: T[];
    columns: Column<T>[];
    rowId: (row: T) => string;
    total: number;
    page: number;
    pageSize: number;
    sort?: string;
    selectable?: boolean;
    /** Rendered in the floating bar while something is selected. */
    bulkActions?: (selection: Selection, clear: () => void) => React.ReactNode;
    rowActions?: (row: T) => React.ReactNode;
    onRowClick?: (row: T) => void;
    /** The body without rows (TableEmpty; a plain <p> gets its shape). */
    empty?: React.ReactNode;
    /** A search or filter is on: without rows the body says that nothing
     * matches and offers `onClearFilters`, instead of `empty`. */
    filtered?: boolean;
    onClearFilters?: () => void;
    /** Remembers hidden columns and density per browser. */
    storageKey: string;
    rowTestId?: string;
    /** What a row is called ("Ayşe Demir"), for its checkbox. */
    rowLabel?: (row: T) => string;
    /** Extra right-click items for a row. */
    rowMenu?: (row: T) => MenuGroup[];
    /**
     * Handles page, size and sort changes instead of the URL (lists that are
     * sorted and paged in the browser, see ClientDataTable).
     */
    onNavigate?: (patch: Record<string, string | number | null>) => void;
    /** Shown at the start of the top bar (search, filters). */
    toolbar?: React.ReactNode;
    /**
     * Rows beyond `total` exist but are not loaded yet (ClientDataTable over
     * a cursor-paged API): the pager goes on past the last known page.
     */
    more?: boolean;
    /** More rows are being loaded. */
    loading?: boolean;
    /**
     * The filter the rows match, for tables that do not keep it in the URL
     * (onNavigate): a change starts a new selection.
     */
    selectionKey?: string;
    /** A row to mark and scroll to (a search result's ?id= deep link). */
    highlightId?: string;
}) {
    const t = useT();
    // The language is fixed per request, so server and browser agree.
    const numberLocale = intlLocale(useLocale());
    const n = (v: number) => v.toLocaleString(numberLocale);
    const router = useRouter();
    const pathname = usePathname();
    const params = useSearchParams();
    const [navigating, startNav] = useTransition();
    const [ids, setIds] = useState<Set<string>>(new Set());
    const [all, setAll] = useState<{ exclude: Set<string> } | null>(null);
    const [lastClicked, setLastClicked] = useState<number | null>(null);
    const [prefs, setPrefs] = useState<{
        hidden: string[];
        density: 'compact' | 'comfortable';
    }>(() => ({
        hidden: columns.filter((c) => c.defaultHidden).map((c) => c.id),
        density: 'comfortable',
    }));

    // Stored preferences load after hydration (the server cannot know them).
    useEffect(() => {
        try {
            const raw = localStorage.getItem(`table:${storageKey}`);
            // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore from the browser
            if (raw) setPrefs((p) => ({ ...p, ...JSON.parse(raw) }));
        } catch {
            // storage unavailable: keep defaults
        }
    }, [storageKey]);
    const savePrefs = (next: typeof prefs) => {
        setPrefs(next);
        try {
            localStorage.setItem(`table:${storageKey}`, JSON.stringify(next));
        } catch {
            // ignore
        }
    };

    const bar = useRef<HTMLDivElement>(null);

    const clear = useCallback(() => {
        setIds(new Set());
        setAll(null);
        setLastClicked(null);
    }, []);

    // A new filter or sort starts a new selection (a select-all stays
    // meaningful only for the same filter); paging keeps it.
    const filterKey = selectionKey ?? withoutPage(params.toString());
    const prevKey = useRef(filterKey);
    useEffect(() => {
        if (prevKey.current === filterKey) return;
        clear();
        prevKey.current = filterKey;
    }, [filterKey, clear]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            // An open menu or dialog takes the key for itself.
            if (e.key === 'Escape' && !e.defaultPrevented) clear();
        };
        if (ids.size === 0 && !all) return;
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [ids, all, clear]);

    const visible = columns.filter((c) => !prefs.hidden.includes(c.id));
    const pageIds = rows.map(rowId);
    const isSelected = (id: string) =>
        all ? !all.exclude.has(id) : ids.has(id);
    const selectedOnPage = pageIds.filter(isSelected).length;
    const allOnPage = pageIds.length > 0 && selectedOnPage === pageIds.length;
    const selection: Selection = all
        ? { mode: 'all', exclude: [...all.exclude], total }
        : { mode: 'ids', ids: [...ids] };
    const count = selectionCount(selection);

    const toggle = (index: number, shift: boolean) => {
        const id = pageIds[index]!;
        const on = !isSelected(id);
        const range =
            shift && lastClicked !== null
                ? pageIds.slice(
                      Math.min(lastClicked, index),
                      Math.max(lastClicked, index) + 1,
                  )
                : [id];
        setLastClicked(index);
        if (all) {
            const ex = new Set(all.exclude);
            for (const r of range) {
                if (on) ex.delete(r);
                else ex.add(r);
            }
            setAll({ exclude: ex });
        } else {
            const next = new Set(ids);
            for (const r of range) {
                if (on) next.add(r);
                else next.delete(r);
            }
            setIds(next);
        }
    };
    const togglePage = () => {
        if (all) {
            const ex = new Set(all.exclude);
            for (const id of pageIds) {
                if (allOnPage) ex.add(id);
                else ex.delete(id);
            }
            setAll({ exclude: ex });
            return;
        }
        const next = new Set(ids);
        for (const id of pageIds) {
            if (allOnPage) next.delete(id);
            else next.add(id);
        }
        setIds(next);
    };

    const go = (patch: Record<string, string | number | null>) =>
        onNavigate
            ? onNavigate(patch)
            : startNav(() => {
                  const p = new URLSearchParams(params.toString());
                  for (const [k, v] of Object.entries(patch)) {
                      if (v === null || v === '') p.delete(k);
                      else p.set(k, String(v));
                  }
                  router.push(`${pathname}?${p}`, { scroll: false });
              });

    const pages = Math.max(1, Math.ceil(total / pageSize));
    // A page size of the caller's own (e.g. 10 on the overview) is a choice too.
    const pageSizes = PAGE_SIZES.includes(pageSize)
        ? PAGE_SIZES
        : [...PAGE_SIZES, pageSize].sort((a, b) => a - b);
    const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
    const to = Math.min(total, page * pageSize);
    const numbers = pageNumbers(page, pages, more);
    const busy = navigating || loading;

    const bodyMenu = useContextMenu((target) => {
        const tr = target.closest<HTMLElement>('tr[data-row-index]');
        if (!tr) return null;
        const i = Number(tr.dataset.rowIndex);
        const row = rows[i];
        if (!row) return null;
        const groups: MenuGroup[] = [...(rowMenu?.(row) ?? [])];
        if (selectable) {
            const on = isSelected(pageIds[i]!);
            groups.push([
                {
                    id: 'select',
                    label: on
                        ? t('contextMenu.deselect')
                        : t('contextMenu.select'),
                    icon: on ? SquareIcon : CheckSquare,
                    run: () => toggle(i, false),
                },
            ]);
        }
        return groups;
    });

    const cellPad = prefs.density === 'compact' ? 'px-3 py-1.5' : 'px-3 py-3';

    return (
        <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                {toolbar && (
                    <div className="flex min-w-0 flex-1 basis-full flex-wrap items-center gap-2 sm:basis-auto">
                        {toolbar}
                    </div>
                )}
                <p
                    className="text-sm text-muted-foreground tabular-nums"
                    data-testid="table-rows"
                    role="status"
                >
                    {t(
                        // Still reading the first page is not "no records".
                        total === 0
                            ? busy
                                ? 'table.loading'
                                : 'table.noRows'
                            : more
                              ? 'table.rowsMore'
                              : 'table.rows',
                        {
                            from: n(from),
                            to: n(to),
                            total: n(total),
                        },
                    )}
                    {busy && (
                        <Loader2 className="ml-2 inline size-3.5 animate-spin" />
                    )}
                </p>
                <div className="flex items-center gap-2">
                    <Segmented
                        aria-label={t('table.density')}
                        value={prefs.density}
                        onValueChange={(density) =>
                            savePrefs({ ...prefs, density })
                        }
                        options={[
                            {
                                value: 'comfortable',
                                title: t('table.comfortable'),
                                label: <Rows3 className="size-4" />,
                            },
                            {
                                value: 'compact',
                                title: t('table.compact'),
                                label: <Rows4 className="size-4" />,
                            },
                        ]}
                    />
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline" size="sm">
                                <Columns3 />
                                {t('table.columns')}
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                            <DropdownMenuLabel>
                                {t('table.columns')}
                            </DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            {columns
                                .filter((c) => c.hideable !== false)
                                .map((c) => (
                                    <DropdownMenuCheckboxItem
                                        key={c.id}
                                        checked={!prefs.hidden.includes(c.id)}
                                        onSelect={(e) => e.preventDefault()}
                                        onCheckedChange={(on) =>
                                            savePrefs({
                                                ...prefs,
                                                hidden: on
                                                    ? prefs.hidden.filter(
                                                          (h) => h !== c.id,
                                                      )
                                                    : [...prefs.hidden, c.id],
                                            })
                                        }
                                    >
                                        {c.header}
                                    </DropdownMenuCheckboxItem>
                                ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>

            {/* Always there, so that a change of it is announced. */}
            <p className="sr-only" role="status">
                {selectable && count > 0
                    ? t(all ? 'table.selectedAll' : 'table.selected', {
                          count: n(count),
                      })
                    : null}
            </p>

            {/* The bar comes last, where it is drawn; this leads there
                without passing every row. */}
            {selectable && count > 0 && bulkActions && (
                <button
                    type="button"
                    className="sr-only rounded-md border bg-background px-3 py-1.5 text-sm focus-visible:not-sr-only focus-visible:w-fit"
                    onClick={() =>
                        bar.current
                            ?.querySelector<HTMLElement>(
                                'button:not([disabled])',
                            )
                            ?.focus()
                    }
                >
                    {t('table.toActions')}
                </button>
            )}

            {selectable && (allOnPage || all) && total > pageIds.length && (
                <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-primary/20 bg-primary/5 px-4 py-2 text-sm">
                    {all ? (
                        <>
                            {t('table.allSelected', { count: n(total) })}
                            <button
                                type="button"
                                className="font-medium text-primary hover:underline"
                                onClick={clear}
                            >
                                {t('table.clearSelection')}
                            </button>
                        </>
                    ) : (
                        <>
                            {t('table.pageSelected', {
                                count: n(pageIds.length),
                            })}
                            <button
                                type="button"
                                className="font-medium text-primary hover:underline"
                                onClick={() => setAll({ exclude: new Set() })}
                            >
                                {t('table.selectAllMatching', {
                                    count: n(total),
                                })}
                            </button>
                        </>
                    )}
                </div>
            )}

            {/* inline-size containment: a wide table scrolls here and never
                widens the grid or flex parents around the table. */}
            <div className="overflow-hidden rounded-2xl border bg-card shadow-xs [contain:inline-size]">
                <div className="[container-type:inline-size] relative overflow-auto md:max-h-[calc(100svh-18rem)]">
                    <table
                        className={cn(
                            'w-full caption-bottom text-sm',
                            navigating && 'opacity-60 transition-opacity',
                        )}
                    >
                        <thead className="sticky top-0 z-10 bg-muted/80 backdrop-blur">
                            <tr className="border-b">
                                {selectable && (
                                    <th className="w-10 px-3">
                                        <Checkbox
                                            aria-label={t('table.selectAll')}
                                            checked={
                                                allOnPage
                                                    ? true
                                                    : selectedOnPage > 0
                                                      ? 'indeterminate'
                                                      : false
                                            }
                                            onCheckedChange={togglePage}
                                        />
                                    </th>
                                )}
                                {visible.map((c) => {
                                    const dir = c.sort
                                        ? sort === c.sort.asc
                                            ? 'asc'
                                            : sort === c.sort.desc
                                              ? 'desc'
                                              : null
                                        : null;
                                    return (
                                        <th
                                            key={c.id}
                                            aria-sort={
                                                dir === 'asc'
                                                    ? 'ascending'
                                                    : dir === 'desc'
                                                      ? 'descending'
                                                      : undefined
                                            }
                                            className={cn(
                                                'h-10 px-3 text-left align-middle text-xs font-medium tracking-wide whitespace-nowrap text-muted-foreground uppercase',
                                                c.className,
                                            )}
                                        >
                                            {c.sort ? (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        go({
                                                            sort:
                                                                dir === 'asc'
                                                                    ? c.sort!
                                                                          .desc
                                                                    : c.sort!
                                                                          .asc,
                                                            page: null,
                                                        })
                                                    }
                                                    className="-mx-1 inline-flex items-center gap-1 rounded px-1 py-0.5 uppercase hover:bg-accent hover:text-foreground"
                                                    title={
                                                        dir === 'asc'
                                                            ? t(
                                                                  'table.sortDesc',
                                                              )
                                                            : t('table.sortAsc')
                                                    }
                                                >
                                                    {c.header}
                                                    {dir === 'asc' ? (
                                                        <ArrowUp className="size-3.5 text-primary" />
                                                    ) : dir === 'desc' ? (
                                                        <ArrowDown className="size-3.5 text-primary" />
                                                    ) : (
                                                        <ArrowUpDown className="size-3.5 opacity-40" />
                                                    )}
                                                </button>
                                            ) : (
                                                c.header
                                            )}
                                        </th>
                                    );
                                })}
                                {rowActions && (
                                    <th className="w-12 px-3">
                                        <span className="sr-only">
                                            {t('table.actions')}
                                        </span>
                                    </th>
                                )}
                            </tr>
                        </thead>
                        <tbody {...bodyMenu}>
                            {rows.length === 0 && (
                                <tr>
                                    <td
                                        colSpan={visible.length + 2}
                                        className="p-0"
                                    >
                                        {/* As wide as the visible part, not as
                                            the table that scrolls sideways. */}
                                        <div className="sticky left-0 w-[100cqw]">
                                            {filtered ? (
                                                <TableNoMatch
                                                    onClear={onClearFilters}
                                                />
                                            ) : (
                                                emptyBody(
                                                    empty,
                                                    t(
                                                        loading
                                                            ? 'table.loading'
                                                            : 'table.empty',
                                                    ),
                                                )
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            )}
                            {rows.map((row, i) => {
                                const id = pageIds[i]!;
                                const on = isSelected(id);
                                const lit = id === highlightId;
                                return (
                                    <tr
                                        key={id}
                                        ref={lit ? scrollToRow : undefined}
                                        data-state={on ? 'selected' : undefined}
                                        data-highlighted={lit || undefined}
                                        data-testid={rowTestId}
                                        data-row-index={i}
                                        onClick={
                                            onRowClick
                                                ? (e) => {
                                                      if (!isRowClick(e))
                                                          return;
                                                      onRowClick(row);
                                                  }
                                                : undefined
                                        }
                                        className={cn(
                                            'group border-b transition-colors last:border-0 hover:bg-muted/40',
                                            on &&
                                                'bg-primary/5 hover:bg-primary/10',
                                            onRowClick && 'cursor-pointer',
                                            lit &&
                                                'bg-primary/10 ring-2 ring-primary/40 ring-inset hover:bg-primary/10',
                                        )}
                                    >
                                        {selectable && (
                                            <td className={cn('w-10', cellPad)}>
                                                <Checkbox
                                                    aria-label={
                                                        rowLabel
                                                            ? t(
                                                                  'table.selectNamed',
                                                                  {
                                                                      name: rowLabel(
                                                                          row,
                                                                      ),
                                                                  },
                                                              )
                                                            : t(
                                                                  'table.selectRow',
                                                              )
                                                    }
                                                    checked={on}
                                                    onClick={(e) => {
                                                        e.preventDefault();
                                                        toggle(i, e.shiftKey);
                                                    }}
                                                />
                                            </td>
                                        )}
                                        {visible.map((c) => (
                                            <td
                                                key={c.id}
                                                className={cn(
                                                    'align-middle',
                                                    cellPad,
                                                    // What the row is about stays
                                                    // readable on phones.
                                                    c.hideable === false &&
                                                        'max-md:min-w-40',
                                                    c.className,
                                                )}
                                            >
                                                {c.cell(row)}
                                            </td>
                                        ))}
                                        {rowActions && (
                                            <td
                                                className={cn(
                                                    'text-right',
                                                    cellPad,
                                                )}
                                            >
                                                {rowActions(row)}
                                            </td>
                                        )}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/20 px-3 py-2">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        {t('table.rowsPerPage')}
                        <Select
                            value={String(pageSize)}
                            onValueChange={(v) => go({ limit: v, page: null })}
                        >
                            <SelectTrigger
                                size="sm"
                                className="w-20"
                                aria-label={t('table.rowsPerPage')}
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {pageSizes.map((s) => (
                                    <SelectItem key={s} value={String(s)}>
                                        {s}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <nav
                        className="flex items-center gap-1"
                        aria-label={t('table.page')}
                    >
                        <Button
                            variant="ghost"
                            size="icon-sm"
                            disabled={page <= 1}
                            onClick={() => go({ page: null })}
                            aria-label={t('table.first')}
                        >
                            <ChevronsLeft />
                        </Button>
                        <Button
                            variant="ghost"
                            size="icon-sm"
                            disabled={page <= 1}
                            onClick={() =>
                                go({ page: page - 1 > 1 ? page - 1 : null })
                            }
                            aria-label={t('table.previous')}
                        >
                            <ChevronLeft />
                        </Button>
                        {numbers.map((x, i) =>
                            x === '…' ? (
                                <span
                                    key={`e${i}`}
                                    className="px-1 text-muted-foreground"
                                    title={
                                        more && i === numbers.length - 1
                                            ? t('table.moreExist')
                                            : undefined
                                    }
                                >
                                    …
                                </span>
                            ) : (
                                <Button
                                    key={x}
                                    size="icon-sm"
                                    variant={x === page ? 'default' : 'ghost'}
                                    aria-current={
                                        x === page ? 'page' : undefined
                                    }
                                    className="min-w-7 tabular-nums"
                                    onClick={() =>
                                        go({ page: x > 1 ? x : null })
                                    }
                                >
                                    {x}
                                </Button>
                            ),
                        )}
                        <Button
                            variant="ghost"
                            size="icon-sm"
                            disabled={page >= pages && !more}
                            onClick={() => go({ page: page + 1 })}
                            aria-label={t('table.next')}
                        >
                            {loading && page >= pages ? (
                                <Loader2 className="animate-spin" />
                            ) : (
                                <ChevronRight />
                            )}
                        </Button>
                        <Button
                            variant="ghost"
                            size="icon-sm"
                            disabled={page >= pages && !more}
                            onClick={() => go({ page: more ? 'last' : pages })}
                            aria-label={t('table.last')}
                        >
                            <ChevronsRight />
                        </Button>
                    </nav>
                </div>
            </div>

            {/* Floats at the bottom of the window. */}
            {selectable && count > 0 && bulkActions && (
                <div
                    ref={bar}
                    data-bottom-bar
                    className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center px-4"
                >
                    <div className="pointer-events-auto flex max-w-full animate-in flex-wrap items-center gap-2 rounded-2xl border bg-popover/95 p-2 pl-4 text-popover-foreground shadow-2xl shadow-black/15 backdrop-blur-xl fade-in-0 slide-in-from-bottom-4">
                        <span
                            className="text-sm font-medium tabular-nums"
                            aria-hidden
                        >
                            {all
                                ? t('table.selectedAll', { count: n(count) })
                                : t('table.selected', { count: n(count) })}
                        </span>
                        <span className="mx-1 h-5 w-px bg-border" />
                        {bulkActions(selection, clear)}
                        <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={clear}
                            aria-label={t('table.clearSelection')}
                        >
                            <X />
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}
