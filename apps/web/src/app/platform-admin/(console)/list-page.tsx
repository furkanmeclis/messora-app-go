'use client';

import Link from 'next/link';
import { useT } from '@/i18n/client';
import { cn } from '@/lib/utils';
import {
    ClearFilters,
    DateRange,
    SearchBox,
    StatusChips,
    type Chip,
} from './admin-table';
import { Heading } from './heading';

/** The filter bar of a list; every part is optional, all live in the URL. */
export type ListFilters = {
    /** The search box (URL parameter `param`, default q). */
    search?: { placeholder: string; param?: string };
    /** Quick status filters (see StatusChips). */
    chips?: {
        chips: Chip[];
        allLabel: string;
        param?: string;
        allValue?: string;
        fallback?: string;
    };
    /** A from/to date range (URL parameters from and to). */
    dateRange?: boolean | { label?: string };
    /** Extra filters, usually FilterSelect. */
    selects?: React.ReactNode;
    /** The URL parameters of `selects`, cleared by "clear filters". */
    selectParams?: string[];
};

/** The URL parameters a filter bar sets. */
export function filterParams(f: ListFilters): string[] {
    const keys: string[] = [];
    if (f.search) keys.push(f.search.param ?? 'q');
    if (f.chips) keys.push(f.chips.param ?? 'status');
    if (f.dateRange) keys.push('from', 'to');
    keys.push(...(f.selectParams ?? []));
    return keys;
}

/**
 * One shell for every admin list (spec §7.2): the heading with its
 * actions and the nav item's tabs (Heading renders them), the filter bar,
 * then the table. `intro` holds what sits between the heading and the
 * list (an entry form), so the filters stay next to their table.
 */
export function AdminListPage({
    title,
    description,
    icon,
    actions,
    intro,
    filters,
    children,
}: {
    title: string;
    description?: string;
    icon: React.ReactNode;
    actions?: React.ReactNode;
    intro?: React.ReactNode;
    filters?: ListFilters;
    children: React.ReactNode;
}) {
    const t = useT();
    const keys = filters ? filterParams(filters) : [];
    const range =
        typeof filters?.dateRange === 'object' ? filters.dateRange : {};
    return (
        <div className="min-w-0">
            <div data-testid="admin-list-header">
                <Heading
                    icon={icon}
                    title={title}
                    description={description}
                    actions={actions}
                />
            </div>
            {intro && <div className="mb-6">{intro}</div>}
            {filters && (keys.length > 0 || filters.selects) && (
                <div
                    role="group"
                    aria-label={t('admin.table.filters')}
                    data-testid="admin-filter-bar"
                    className="mb-3 flex min-w-0 flex-wrap items-center gap-2"
                >
                    {filters.search && (
                        <SearchBox
                            placeholder={filters.search.placeholder}
                            param={filters.search.param}
                        />
                    )}
                    {filters.chips && <StatusChips {...filters.chips} />}
                    {filters.selects}
                    {filters.dateRange && <DateRange label={range.label} />}
                    {keys.length > 0 && <ClearFilters keys={keys} />}
                </div>
            )}
            <div data-testid="admin-table" className="min-w-0">
                {children}
            </div>
        </div>
    );
}

/**
 * The views of one list page (a page's own sub-lists, not nav tabs): links
 * styled like the status chips, the active one marked.
 */
export function ViewChips({
    label,
    items,
}: {
    label: string;
    items: {
        href: string;
        label: React.ReactNode;
        active: boolean;
        count?: number;
        testId?: string;
    }[];
}) {
    return (
        <nav
            aria-label={label}
            className="flex max-w-full flex-wrap items-center gap-1.5"
        >
            {items.map((i) => (
                <Link
                    key={i.href}
                    href={i.href}
                    scroll={false}
                    aria-current={i.active ? 'page' : undefined}
                    data-testid={i.testId}
                    className={cn(
                        'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium whitespace-nowrap transition-colors',
                        i.active
                            ? 'border-primary/40 bg-primary/10 text-foreground'
                            : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                >
                    {i.label}
                    {!!i.count && (
                        <span className="rounded-full bg-muted px-1.5 text-[10px] tabular-nums">
                            {i.count}
                        </span>
                    )}
                </Link>
            ))}
        </nav>
    );
}
