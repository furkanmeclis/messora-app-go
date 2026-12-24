'use client';

import { isValidElement } from 'react';
import { Inbox, SearchX, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { useT } from '@/i18n/client';

/**
 * What a table's body shows without rows: a round icon, one short bold
 * sentence, a line of help and the page's main action.
 */
export function TableEmpty({
    icon: Icon = Inbox,
    title,
    hint,
    children,
}: {
    icon?: LucideIcon;
    title: React.ReactNode;
    hint?: React.ReactNode;
    /** The page's main action, a help link. */
    children?: React.ReactNode;
}) {
    return (
        <Empty className="py-14">
            <EmptyHeader>
                <EmptyMedia variant="icon">
                    <Icon />
                </EmptyMedia>
                <EmptyTitle>{title}</EmptyTitle>
                {hint && <EmptyDescription>{hint}</EmptyDescription>}
            </EmptyHeader>
            {children && <EmptyContent>{children}</EmptyContent>}
        </Empty>
    );
}

/** Rows exist, but the search or the filters leave none. */
export function TableNoMatch({ onClear }: { onClear?: () => void }) {
    const t = useT();
    return (
        <TableEmpty
            icon={SearchX}
            title={t('table.noMatchTitle')}
            hint={t('table.noMatchHint')}
        >
            {onClear && (
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onClear}
                    data-testid="table-clear-filters"
                >
                    {t('table.clearFilters')}
                </Button>
            )}
        </TableEmpty>
    );
}

/**
 * A page's own empty content in the shared shape: a bare sentence (a <p>)
 * gets the icon and the layout, anything richer stays as the page wrote it.
 */
export function emptyBody(
    empty: React.ReactNode,
    fallback: string,
): React.ReactNode {
    if (empty === undefined || empty === null || empty === false)
        return <TableEmpty title={fallback} />;
    if (typeof empty === 'string') return <TableEmpty title={empty} />;
    if (
        isValidElement<{ children?: React.ReactNode }>(empty) &&
        empty.type === 'p'
    )
        return <TableEmpty title={empty.props.children} />;
    return empty;
}
