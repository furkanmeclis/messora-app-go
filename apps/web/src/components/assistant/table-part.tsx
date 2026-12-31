'use client';

import { useId, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    ChevronLeft,
    ChevronRight,
    Info,
    Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useLocale, useT } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';
import { fold } from '@/i18n/text';
import {
    formatValue,
    isFigure,
    nextSort,
    PAGE_SIZE,
    recordHref,
    viewRows,
    type AssistantTable,
    type Sort,
} from '@/lib/assistant-view';
import { cn } from '@/lib/utils';
import { useViewFormat } from './use-view-format';

/** The frame of a chart or a table: its title, what it shows, a note. */
export function ViewCard({
    title,
    description,
    partial,
    action,
    children,
    ...props
}: {
    title: string;
    description?: string;
    partial: boolean;
    action?: ReactNode;
    children: ReactNode;
} & React.ComponentProps<'figure'>) {
    const t = useT();
    const id = useId();
    return (
        <figure
            aria-labelledby={id}
            className="my-2 min-w-0 rounded-xl border bg-card p-3 text-card-foreground"
            {...props}
        >
            <figcaption className="mb-2 flex items-start gap-2">
                <span className="min-w-0 flex-1">
                    <span
                        id={id}
                        className="block text-sm font-semibold break-words"
                    >
                        {title}
                    </span>
                    {description && (
                        <span className="block text-xs break-words text-muted-foreground">
                            {description}
                        </span>
                    )}
                </span>
                {action}
            </figcaption>
            {children}
            {partial && (
                <p
                    className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"
                    data-testid="assistant-view-partial"
                >
                    <Info aria-hidden className="size-3.5 shrink-0" />
                    {t('assistant.view.partial')}
                </p>
            )}
        </figure>
    );
}

/** Rows to sort by a heading, search and page; a row opens its record. */
export function TableView({ table }: { table: AssistantTable }) {
    const t = useT();
    const f = useViewFormat();
    const locale = intlLocale(useLocale());
    const [q, setQ] = useState('');
    const [sort, setSort] = useState<Sort | null>(null);
    const [page, setPage] = useState(1);
    const rows = useMemo(() => {
        const collator = new Intl.Collator(locale, {
            numeric: true,
            sensitivity: 'base',
        });
        return viewRows(table, f, { q, sort, fold, compare: collator.compare });
    }, [table, f, q, sort, locale]);
    const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    const at = Math.min(page, pages);
    const shown = rows.slice((at - 1) * PAGE_SIZE, at * PAGE_SIZE);
    return (
        <div data-testid="assistant-table">
            {table.rows.length > 5 && (
                <div className="relative mb-2">
                    <Search
                        aria-hidden
                        className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                    />
                    <Input
                        type="search"
                        value={q}
                        maxLength={100}
                        aria-label={t('assistant.view.search')}
                        placeholder={t('assistant.view.search')}
                        className="h-8 pl-8 text-xs"
                        onChange={(e) => {
                            setQ(e.target.value);
                            setPage(1);
                        }}
                    />
                </div>
            )}
            <div
                className="overflow-x-auto rounded-lg border outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                role="region"
                tabIndex={0}
                aria-label={table.title}
            >
                <table className="w-full border-collapse text-xs">
                    <thead className="bg-muted/60">
                        <tr>
                            {table.columns.map((c, i) => {
                                const on = sort?.column === i;
                                const Icon = !on
                                    ? ArrowUpDown
                                    : sort.desc
                                      ? ArrowDown
                                      : ArrowUp;
                                return (
                                    <th
                                        key={i}
                                        scope="col"
                                        aria-sort={
                                            !on
                                                ? 'none'
                                                : sort.desc
                                                  ? 'descending'
                                                  : 'ascending'
                                        }
                                        className={cn(
                                            'p-0 font-medium',
                                            isFigure(c.kind)
                                                ? 'text-right'
                                                : 'text-left',
                                        )}
                                    >
                                        <button
                                            type="button"
                                            title={t('assistant.view.sort', {
                                                column: c.label,
                                            })}
                                            onClick={() => {
                                                setSort(nextSort(sort, i));
                                                setPage(1);
                                            }}
                                            className="inline-flex min-h-8 items-center gap-1 px-2.5 whitespace-nowrap outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:min-h-11"
                                        >
                                            {c.label}
                                            <Icon
                                                aria-hidden
                                                className={cn(
                                                    'size-3',
                                                    !on && 'opacity-40',
                                                )}
                                            />
                                        </button>
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody>
                        {shown.map((r, k) => {
                            const href = recordHref(r.href);
                            return (
                                <tr
                                    key={k}
                                    className="border-t"
                                    data-testid="assistant-table-row"
                                >
                                    {table.columns.map((c, i) => {
                                        const v = formatValue(
                                            f,
                                            r.cells[i],
                                            c.kind,
                                            c.currency,
                                        );
                                        return (
                                            <td
                                                key={i}
                                                className={cn(
                                                    'max-w-72 min-w-20 px-2.5 py-1.5 align-top break-words',
                                                    isFigure(c.kind) &&
                                                        'text-right whitespace-nowrap tabular-nums',
                                                )}
                                            >
                                                {i === 0 && href ? (
                                                    <Link
                                                        href={href}
                                                        className="font-medium text-primary underline"
                                                        aria-label={
                                                            r.cells[0] == null
                                                                ? t(
                                                                      'assistant.view.open',
                                                                  )
                                                                : undefined
                                                        }
                                                    >
                                                        {v}
                                                    </Link>
                                                ) : (
                                                    v
                                                )}
                                            </td>
                                        );
                                    })}
                                </tr>
                            );
                        })}
                        {shown.length === 0 && (
                            <tr>
                                <td
                                    colSpan={table.columns.length}
                                    className="px-2.5 py-4 text-center text-muted-foreground"
                                >
                                    {t('assistant.view.noMatch')}
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            <div
                className="mt-2 flex items-center gap-2 text-xs text-muted-foreground"
                aria-live="polite"
            >
                <span>{t('assistant.view.rows', { count: rows.length })}</span>
                {pages > 1 && (
                    <span className="ml-auto flex items-center gap-1">
                        <Button
                            variant="ghost"
                            size="icon"
                            className="size-8 pointer-coarse:size-11"
                            disabled={at <= 1}
                            aria-label={t('assistant.view.previous')}
                            onClick={() => setPage(at - 1)}
                        >
                            <ChevronLeft />
                        </Button>
                        {t('assistant.view.page', { page: at, pages })}
                        <Button
                            variant="ghost"
                            size="icon"
                            className="size-8 pointer-coarse:size-11"
                            disabled={at >= pages}
                            aria-label={t('assistant.view.next')}
                            onClick={() => setPage(at + 1)}
                        >
                            <ChevronRight />
                        </Button>
                    </span>
                )}
            </div>
        </div>
    );
}

export function TablePart({ table }: { table: AssistantTable }) {
    return (
        <ViewCard
            title={table.title}
            description={table.description}
            partial={table.partial}
            data-testid="assistant-table-card"
        >
            <TableView table={table} />
        </ViewCard>
    );
}
