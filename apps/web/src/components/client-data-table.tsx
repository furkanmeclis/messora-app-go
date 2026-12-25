'use client';

import { fold } from '@/i18n/text';
import { useEffect, useMemo, useState } from 'react';
import { Info, Search } from 'lucide-react';
import {
    DataTable,
    type Column,
    type Selection,
} from '@/components/data-table';
import type { MenuGroup } from '@/components/context-menu';
import { Input } from '@/components/ui/input';
import type { TablePaging } from '@/hooks/use-cursor-rows';
import { useLocale, useT } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';
import { pageOf } from '@/lib/deep-link';
import { MAX_LOADED_ROWS, rowsWanted } from '@/lib/paging';

export type ClientColumn<T> = Omit<Column<T>, 'sort'> & {
    /** Makes the column sortable by this value. */
    sortValue?: (row: T) => string | number | Date | null | undefined;
};

/**
 * DataTable for lists the page holds in the browser: sorting, paging and
 * search happen there; selection, bulk actions, column visibility, density
 * and the row menu work as in server-paged tables.
 *
 * With `paging` (a cursor-paged API, see useCursorRows) the rows arrive in
 * chunks and the table's own pager is the only control: it keeps the next
 * page loaded, goes on past the last loaded page while more rows exist, and
 * loads everything (up to a cap) for the last page, a search or a sort.
 */
export function ClientDataTable<T>({
    rows,
    columns,
    rowId,
    storageKey,
    searchText,
    searchPlaceholder,
    toolbar,
    initialSort,
    pageSize: initialPageSize = 25,
    selectable = false,
    bulkActions,
    rowActions,
    rowMenu,
    onRowClick,
    empty,
    filtered = false,
    onClearFilters,
    rowTestId,
    rowLabel,
    paging,
    highlightId,
}: {
    rows: T[];
    columns: ClientColumn<T>[];
    rowId: (row: T) => string;
    storageKey: string;
    /** Text a search matches against; no search box without it. */
    searchText?: (row: T) => string;
    searchPlaceholder?: string;
    /** Extra filters beside the search box. */
    toolbar?: React.ReactNode;
    /** "<column id>" ascending or "-<column id>" descending. */
    initialSort?: string;
    pageSize?: number;
    selectable?: boolean;
    /** The selected rows' ids (a select-all is resolved to ids). */
    bulkActions?: (ids: string[], clear: () => void) => React.ReactNode;
    rowActions?: (row: T) => React.ReactNode;
    rowMenu?: (row: T) => MenuGroup[];
    onRowClick?: (row: T) => void;
    empty?: React.ReactNode;
    /** A filter of the page's own (`toolbar`) is on; the search box counts
     * by itself. Without rows the body then offers to clear them. */
    filtered?: boolean;
    /** Clears the page's own filters (with the search). */
    onClearFilters?: () => void;
    /** @deprecated The table words "nothing matches" itself. */
    noMatch?: React.ReactNode;
    rowTestId?: string;
    /** What a row is called, for its checkbox. */
    rowLabel?: (row: T) => string;
    /** Rows beyond `rows` can be loaded (see useCursorRows). */
    paging?: TablePaging;
    /**
     * A row to mark and scroll to (a search result's ?id= deep link); the
     * table turns to the page that holds it.
     */
    highlightId?: string;
}) {
    const t = useT();
    const locale = intlLocale(useLocale());
    const [q, setQ] = useState('');
    const [sort, setSort] = useState(initialSort ?? '');
    // Infinity: the last page, however many rows arrive.
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(initialPageSize);

    // A search or another order is only right over every row: load them
    // (up to the cap); otherwise keep one page ahead of the one shown.
    const searching = q.trim() !== '';
    const wantAll = searching || sort !== (initialSort ?? '');
    const want = rowsWanted({ page, pageSize, wantAll });
    const hasMore = paging?.hasMore ?? false;
    const ensure = paging?.ensure;
    useEffect(() => {
        if (ensure && hasMore && rows.length < want) ensure(want);
    }, [ensure, hasMore, rows.length, want]);

    const matching = useMemo(() => {
        const needle = fold(q.trim());
        let out =
            needle && searchText
                ? rows.filter((r) => fold(searchText(r)).includes(needle))
                : rows;
        const desc = sort.startsWith('-');
        const col = columns.find((c) => c.id === (desc ? sort.slice(1) : sort));
        if (col?.sortValue) {
            const val = col.sortValue;
            const collator = new Intl.Collator(locale, {
                numeric: true,
                sensitivity: 'base',
            });
            out = [...out].sort((a, b) => {
                const x = val(a);
                const y = val(b);
                if (x == null && y == null) return 0;
                if (x == null) return 1; // empty values last either way
                if (y == null) return -1;
                const c =
                    typeof x === 'string' && typeof y === 'string'
                        ? collator.compare(x, y)
                        : Number(x) - Number(y);
                return desc ? -c : c;
            });
        }
        return out;
    }, [rows, q, sort, columns, searchText, locale]);

    // Turn to the highlighted row's page once per id (state set while
    // rendering, as for derived state; the user may page on afterwards).
    const [shownFor, setShownFor] = useState<string | undefined>(undefined);
    if (highlightId !== shownFor) {
        setShownFor(highlightId);
        const i = highlightId
            ? matching.findIndex((r) => rowId(r) === highlightId)
            : -1;
        if (i >= 0) setPage(pageOf(i, pageSize));
    }

    const pages = Math.max(1, Math.ceil(matching.length / pageSize));
    const current = Math.min(page, pages);
    const shown = matching.slice((current - 1) * pageSize, current * pageSize);

    const resolve = (s: Selection) => {
        if (s.mode === 'ids') return s.ids;
        const ex = new Set(s.exclude);
        return matching.map(rowId).filter((id) => !ex.has(id));
    };

    return (
        <DataTable
            rows={shown}
            columns={columns.map(({ sortValue, ...c }) => ({
                ...c,
                sort: sortValue ? { asc: c.id, desc: `-${c.id}` } : undefined,
            }))}
            rowId={rowId}
            total={matching.length}
            page={current}
            pageSize={pageSize}
            sort={sort}
            selectable={selectable}
            bulkActions={
                bulkActions
                    ? (selection, clear) =>
                          bulkActions(resolve(selection), clear)
                    : undefined
            }
            rowActions={rowActions}
            rowMenu={rowMenu}
            onRowClick={onRowClick}
            empty={empty}
            filtered={filtered || (searching && rows.length > 0)}
            onClearFilters={
                searching || onClearFilters
                    ? () => {
                          setQ('');
                          setPage(1);
                          onClearFilters?.();
                      }
                    : undefined
            }
            storageKey={storageKey}
            rowTestId={rowTestId}
            rowLabel={rowLabel}
            highlightId={highlightId}
            more={hasMore}
            loading={paging?.loading}
            onNavigate={(patch) => {
                if ('sort' in patch) setSort(String(patch.sort ?? ''));
                if ('limit' in patch && patch.limit)
                    setPageSize(Number(patch.limit));
                if ('page' in patch)
                    setPage(
                        patch.page === 'last'
                            ? Infinity
                            : patch.page
                              ? Number(patch.page)
                              : 1,
                    );
            }}
            toolbar={
                searchText || toolbar || paging?.capped ? (
                    <>
                        {searchText && (
                            <div className="relative w-full sm:w-64">
                                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                    type="search"
                                    aria-label={
                                        searchPlaceholder ?? t('table.search')
                                    }
                                    placeholder={
                                        searchPlaceholder ?? t('table.search')
                                    }
                                    className="pl-8"
                                    value={q}
                                    onChange={(e) => {
                                        setQ(e.target.value);
                                        setPage(1);
                                    }}
                                />
                            </div>
                        )}
                        {hasMore && wantAll && (
                            <span
                                className="inline-flex items-center gap-1 text-xs text-muted-foreground"
                                title={t('table.loadedOnlyHint')}
                                data-testid="table-loaded-only"
                            >
                                <Info className="size-3.5" />
                                {t('table.loadedOnly')}
                            </span>
                        )}
                        {toolbar}
                        {paging?.capped && (
                            <p
                                className="w-full text-xs text-muted-foreground"
                                data-testid="table-capped"
                            >
                                {t('table.capped', {
                                    count: MAX_LOADED_ROWS.toLocaleString(
                                        locale,
                                    ),
                                })}
                            </p>
                        )}
                    </>
                ) : undefined
            }
        />
    );
}
