'use client';

import { useState } from 'react';
import {
    ClientDataTable,
    type ClientColumn,
} from '@/components/client-data-table';
import { Segmented } from '@/components/ui/segmented';
import { useT } from '@/i18n/client';

/** A number of a breakdown's row; its header sorts by it. */
export type BreakdownColumn<T> = {
    id: string;
    header: string;
    sort: (row: T) => number;
    value: (row: T) => string;
};

/**
 * One table at a time instead of a wall of cards: the choice above it says
 * what the figures are broken down by.
 */
export function Breakdowns({
    items,
}: {
    items: { id: string; title: string; table: React.ReactNode }[];
}) {
    const t = useT();
    const [id, setId] = useState(items[0]?.id);
    const shown = items.find((i) => i.id === id) ?? items[0];
    return (
        <section
            aria-label={t('google.common.breakdown')}
            className="grid min-w-0 gap-3"
        >
            <Segmented
                aria-label={t('google.common.breakdown')}
                options={items.map((i) => ({
                    value: i.id,
                    label: i.title,
                    testId: `by-${i.id}`,
                }))}
                value={shown?.id}
                onValueChange={setId}
                className="justify-self-start"
            />
            {/* A key per table: its search and sort are its own. */}
            <div key={shown?.id} className="min-w-0">
                {shown?.table}
            </div>
        </section>
    );
}

export function BreakdownTable<T>({
    id,
    nameHeader,
    rows,
    name,
    label,
    columns,
    empty,
    note,
    testId,
}: {
    /** Keeps the reader's column choice apart per table. */
    id: string;
    nameHeader: string;
    rows: T[];
    /** The row's identity and what the search looks in. */
    name: (row: T) => string;
    /** What is shown for it, when not the name itself. */
    label?: (row: T) => React.ReactNode;
    columns: BreakdownColumn<T>[];
    empty?: string;
    note?: string;
    testId: string;
}) {
    const t = useT();
    const all: ClientColumn<T>[] = [
        {
            id: 'name',
            header: nameHeader,
            sortValue: name,
            cell: (r) => (
                <span
                    className="block max-w-56 truncate sm:max-w-md xl:max-w-2xl"
                    title={name(r)}
                >
                    {label ? label(r) : name(r)}
                </span>
            ),
        },
        ...columns.map((c) => ({
            id: c.id,
            header: c.header,
            sortValue: c.sort,
            className: 'text-right tabular-nums',
            cell: c.value,
        })),
    ];
    return (
        <div className="grid min-w-0 gap-2" data-testid={testId}>
            <ClientDataTable
                rows={rows}
                columns={all}
                rowId={name}
                storageKey={`google-${id}`}
                searchText={name}
                searchPlaceholder={t('google.common.filter')}
                initialSort={`-${columns[0]!.id}`}
                empty={empty ?? t('google.common.none')}
                noMatch={t('google.common.noMatch')}
            />
            {note && <p className="text-xs text-muted-foreground">{note}</p>}
        </div>
    );
}
