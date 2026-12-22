'use client';

import { useRouter } from 'next/navigation';
import { Bug } from 'lucide-react';
import {
    ClientDataTable,
    type ClientColumn,
} from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { Badge } from '@/components/ui/badge';
import { useT, useNumbers } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { EmptyState } from '../admin-table';
import { ToneBadge } from '../ops-ui';

type Group = Schemas['ErrorGroup'];

/** The error groups; the filters live in the page's filter bar. */
export function ErrorList({ rows }: { rows: Group[] }) {
    const t = useT();
    const { number } = useNumbers();
    const router = useRouter();
    const fmt = useFormatDateTime();
    const columns: ClientColumn<Group>[] = [
        {
            id: 'message',
            header: t('ops.errors.columns.message'),
            cell: (r) => (
                <span className="line-clamp-2 max-w-xl min-w-56 font-mono text-xs break-all">
                    {r.message}
                </span>
            ),
            hideable: false,
        },
        {
            id: 'source',
            header: t('ops.errors.columns.source'),
            cell: (r) => (
                <Badge variant="outline">
                    {t(`ops.errors.source.${r.source}`)}
                </Badge>
            ),
            sortValue: (r) => r.source,
        },
        {
            id: 'route',
            header: t('ops.errors.columns.route'),
            cell: (r) => (
                <span className="font-mono text-xs">{r.route || '—'}</span>
            ),
            sortValue: (r) => r.route,
        },
        {
            id: 'count',
            header: t('ops.errors.columns.count'),
            cell: (r) => number(r.count),
            sortValue: (r) => r.count,
        },
        {
            id: 'last_seen',
            header: t('ops.errors.columns.lastSeen'),
            cell: (r) => (
                <span className="whitespace-nowrap">{fmt(r.last_seen)}</span>
            ),
            sortValue: (r) => r.last_seen,
        },
        {
            id: 'status',
            header: t('ops.errors.columns.status'),
            cell: (r) => (
                <ToneBadge level={r.status}>
                    {t(`ops.errors.status.${r.status}`)}
                </ToneBadge>
            ),
            sortValue: (r) => r.status,
        },
    ];
    return (
        <div data-testid="errors">
            <ClientDataTable
                rows={rows}
                columns={columns}
                rowId={(r) => r.id}
                storageKey="platform-errors"
                initialSort="-last_seen"
                rowTestId="error-row"
                onRowClick={(r) => router.push(`/errors/${r.id}`)}
                empty={
                    <EmptyState icon={<Bug />} title={t('ops.errors.empty')} />
                }
            />
        </div>
    );
}
