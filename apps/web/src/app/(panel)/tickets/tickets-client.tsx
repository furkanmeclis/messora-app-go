'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Ticket as TicketIcon, X } from 'lucide-react';
import {
    ClientDataTable,
    type ClientColumn,
} from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { Segmented } from '@/components/ui/segmented';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useCursorRows } from '@/hooks/use-cursor-rows';
import { useT } from '@/i18n/client';
import { ticketsHref, type TicketFilters } from '@/lib/ticket-filters';
import type { Schemas } from '@/lib/types';
import { PersonAvatar } from '../departments/person-avatar';
import { loadTicketsAction } from './actions';
import {
    PRIORITIES,
    STATUSES,
    TicketPriorityLabel,
    TicketStatusLabel,
} from './ticket-ui';

type Ticket = Schemas['Ticket'];
const ALL = '__all__';
const EVERYONE = 'everyone';

/** The tickets table; its filters live in the address. */
export function TicketsClient({
    initial,
    initialCursor,
    departments,
    filters,
}: {
    initial: Ticket[];
    initialCursor?: string;
    departments: Schemas['DepartmentRef'][];
    filters: TicketFilters;
}) {
    const t = useT();
    const router = useRouter();
    const formatDateTime = useFormatDateTime();
    const { rows, paging } = useCursorRows({
        initial,
        initialCursor,
        rowId: (x) => x.id,
        fetchPage: async (cursor) => {
            const r = await loadTicketsAction(filters, cursor);
            return notify(r) ? r.data : null;
        },
    });
    const go = (patch: Partial<TicketFilters>) =>
        router.push(ticketsHref({ ...filters, ...patch }));
    const filtered = Object.values(filters).some(Boolean);
    const select = (
        k: 'status' | 'priority' | 'department',
        items: [string, string][],
    ) => (
        <Select
            value={filters[k] || ALL}
            onValueChange={(v) => go({ [k]: v === ALL ? '' : v })}
        >
            <SelectTrigger
                size="sm"
                className="w-auto max-w-48 min-w-32"
                aria-label={t(`tickets.fields.${k}`)}
            >
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value={ALL}>{t(`tickets.any.${k}`)}</SelectItem>
                {items.map(([v, l]) => (
                    <SelectItem key={v} value={v}>
                        {l}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
    const columns: ClientColumn<Ticket>[] = [
        {
            id: 'subject',
            header: t('tickets.fields.subject'),
            hideable: false,
            sortValue: (x) => x.number,
            className: 'whitespace-normal',
            cell: (x) => (
                <div className="min-w-56">
                    <Link
                        className="line-clamp-2 font-medium hover:underline"
                        href={`/tickets/${x.id}`}
                    >
                        <span className="mr-1.5 font-normal text-muted-foreground tabular-nums">
                            #{x.number}
                        </span>
                        {x.subject}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                        {x.contact.name || x.contact.phone}
                    </div>
                </div>
            ),
        },
        {
            id: 'status',
            header: t('tickets.fields.status'),
            sortValue: (x) => STATUSES.indexOf(x.status),
            cell: (x) => (
                <span className="flex items-center gap-2">
                    <TicketStatusLabel status={x.status} />
                    {x.overdue && (
                        <Badge
                            variant="destructive"
                            data-testid="ticket-overdue"
                        >
                            {t('tickets.overdue')}
                        </Badge>
                    )}
                </span>
            ),
        },
        {
            id: 'priority',
            header: t('tickets.fields.priority'),
            sortValue: (x) => PRIORITIES.indexOf(x.priority),
            cell: (x) => <TicketPriorityLabel priority={x.priority} />,
        },
        {
            id: 'department',
            header: t('tickets.fields.department'),
            sortValue: (x) => x.department?.name,
            cell: (x) => x.department?.name ?? '—',
        },
        {
            id: 'assignee',
            header: t('tickets.fields.assignee'),
            sortValue: (x) => x.assignee?.name,
            cell: (x) =>
                x.assignee ? (
                    <span className="flex items-center gap-2">
                        <PersonAvatar name={x.assignee.name} size="sm" />
                        {x.assignee.name}
                    </span>
                ) : (
                    <span className="text-muted-foreground">
                        {t('tickets.fields.nobody')}
                    </span>
                ),
        },
        {
            id: 'updated',
            header: t('tickets.fields.updated'),
            sortValue: (x) => new Date(x.updated_at),
            cell: (x) => (
                <span className="text-xs text-muted-foreground tabular-nums">
                    {formatDateTime(x.updated_at)}
                </span>
            ),
        },
    ];
    return (
        <ClientDataTable
            rows={rows}
            columns={columns}
            rowId={(x) => x.id}
            storageKey="tickets"
            rowTestId="ticket-row"
            paging={paging}
            searchPlaceholder={t('tickets.search')}
            searchText={(x) =>
                `#${x.number} ${x.subject} ${x.contact.name} ${x.contact.phone ?? ''}`
            }
            onRowClick={(x) => router.push(`/tickets/${x.id}`)}
            toolbar={
                <>
                    <Segmented
                        aria-label={t('tickets.fields.assignee')}
                        value={filters.assignee || EVERYONE}
                        onValueChange={(v) =>
                            go({
                                assignee:
                                    v === EVERYONE
                                        ? ''
                                        : (v as TicketFilters['assignee']),
                            })
                        }
                        options={[
                            { value: EVERYONE, label: t('tickets.all') },
                            { value: 'me', label: t('tickets.mine') },
                            {
                                value: 'unassigned',
                                label: t('tickets.unassigned'),
                            },
                        ]}
                    />
                    {select(
                        'status',
                        STATUSES.map((s) => [s, t(`tickets.statuses.${s}`)]),
                    )}
                    {select(
                        'priority',
                        PRIORITIES.map((s) => [
                            s,
                            t(`tickets.priorities.${s}`),
                        ]),
                    )}
                    {departments.length > 0 &&
                        select(
                            'department',
                            departments.map((d) => [d.id, d.name]),
                        )}
                    <Button
                        variant={filters.overdue ? 'secondary' : 'outline'}
                        size="sm"
                        aria-pressed={!!filters.overdue}
                        title={t('tickets.overdueHint')}
                        onClick={() =>
                            go({ overdue: filters.overdue ? '' : '1' })
                        }
                        data-testid="tickets-overdue"
                    >
                        {filters.overdue && <Check />}
                        {t('tickets.overdue')}
                    </Button>
                    {filtered && (
                        <Button variant="ghost" size="sm" asChild>
                            <Link href="/tickets">
                                <X /> {t('tickets.clearFilters')}
                            </Link>
                        </Button>
                    )}
                </>
            }
            empty={
                <Empty>
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <TicketIcon />
                        </EmptyMedia>
                        <EmptyTitle>
                            {t(filtered ? 'tickets.noMatch' : 'tickets.empty')}
                        </EmptyTitle>
                        {!filtered && (
                            <EmptyDescription>
                                {t('tickets.emptyHint')}
                            </EmptyDescription>
                        )}
                    </EmptyHeader>
                    <EmptyContent>
                        <Button variant="outline" size="sm" asChild>
                            <Link href={filtered ? '/tickets' : '/inbox'}>
                                {filtered
                                    ? t('tickets.clearFilters')
                                    : t('nav.inbox')}
                            </Link>
                        </Button>
                    </EmptyContent>
                </Empty>
            }
        />
    );
}
