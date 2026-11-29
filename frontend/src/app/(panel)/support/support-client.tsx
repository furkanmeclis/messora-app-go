'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LifeBuoy } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { Badge } from '@/components/ui/badge';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { Segmented } from '@/components/ui/segmented';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { statusVariant } from '@/lib/support';
import type { Schemas } from '@/lib/types';

type Ticket = Schemas['SupportTicket'];
type Filter = 'active' | 'all' | 'mine';

export function StatusBadge({ status }: { status: string }) {
    const t = useT();
    return (
        <Badge variant={statusVariant(status)} data-testid="support-status">
            {t(`support.status.${status}` as MessageKey)}
        </Badge>
    );
}

export function PriorityBadge({ priority }: { priority: string }) {
    const t = useT();
    return (
        <Badge variant={priority === 'high' ? 'destructive' : 'outline'}>
            {t(`support.priority.${priority}` as MessageKey)}
        </Badge>
    );
}

/** The workspace's tickets: status, category and last update. */
export function TicketTable({
    tickets,
    categories,
    userId,
}: {
    userId: string;
    tickets: Ticket[];
    categories: Schemas['SupportOptions']['categories'];
}) {
    const t = useT();
    const router = useRouter();
    const fmt = useFormatDateTime();
    const [filter, setFilter] = useState<Filter>('active');
    const label = (k: string) =>
        categories.find((c) => c.key === k)?.label ?? k;
    const rows = useMemo(
        () =>
            tickets.filter((x) =>
                filter === 'active'
                    ? x.status !== 'closed'
                    : filter === 'mine'
                      ? x.created_by?.id === userId
                      : true,
            ),
        [tickets, filter, userId],
    );
    return (
        <ClientDataTable
            rows={rows}
            rowId={(x) => x.id}
            storageKey="support-tickets"
            initialSort="-updated"
            rowTestId="support-ticket-row"
            searchText={(x) => `${x.number} ${x.subject} ${label(x.category)}`}
            searchPlaceholder={t('table.search')}
            onRowClick={(x) => router.push(`/support/${x.id}`)}
            toolbar={
                <Segmented
                    value={filter}
                    onValueChange={setFilter}
                    options={(['active', 'mine', 'all'] as const).map((k) => ({
                        value: k,
                        label: t(`support.filter.${k}`),
                    }))}
                />
            }
            empty={
                <Empty className="py-12">
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <LifeBuoy />
                        </EmptyMedia>
                        <EmptyTitle>{t('support.empty')}</EmptyTitle>
                        <EmptyDescription>
                            {t('support.emptyHint')}
                        </EmptyDescription>
                    </EmptyHeader>
                </Empty>
            }
            noMatch={
                <p className="p-8 text-center text-sm text-muted-foreground">
                    {t('table.noMatch')}
                </p>
            }
            columns={[
                {
                    id: 'subject',
                    header: t('support.columns.subject'),
                    hideable: false,
                    sortValue: (x) => x.subject,
                    cell: (x) => (
                        <div className="min-w-0">
                            <Link
                                href={`/support/${x.id}`}
                                className="font-medium hover:underline"
                                onClick={(e) => e.stopPropagation()}
                            >
                                {x.subject}
                            </Link>
                            <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
                                {x.number}
                                {x.unread && (
                                    <Badge
                                        className="font-sans"
                                        data-testid="support-unread"
                                    >
                                        {t('support.unread')}
                                    </Badge>
                                )}
                            </div>
                        </div>
                    ),
                },
                {
                    id: 'status',
                    header: t('support.columns.status'),
                    sortValue: (x) => x.status,
                    cell: (x) => <StatusBadge status={x.status} />,
                },
                {
                    id: 'category',
                    header: t('support.columns.category'),
                    sortValue: (x) => label(x.category),
                    cell: (x) => label(x.category),
                },
                {
                    id: 'priority',
                    header: t('support.columns.priority'),
                    defaultHidden: true,
                    sortValue: (x) =>
                        ['low', 'normal', 'high'].indexOf(x.priority),
                    cell: (x) => <PriorityBadge priority={x.priority} />,
                },
                {
                    id: 'createdBy',
                    header: t('support.columns.createdBy'),
                    sortValue: (x) => x.created_by?.name ?? '',
                    cell: (x) => x.created_by?.name ?? '—',
                },
                {
                    id: 'updated',
                    header: t('support.columns.updated'),
                    sortValue: (x) => new Date(x.last_activity_at),
                    cell: (x) => (
                        <span className="text-sm whitespace-nowrap text-muted-foreground">
                            {fmt(x.last_activity_at)}
                        </span>
                    ),
                },
            ]}
        />
    );
}
