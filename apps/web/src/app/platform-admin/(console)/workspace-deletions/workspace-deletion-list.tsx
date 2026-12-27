'use client';

import Link from 'next/link';
import { CalendarX2 } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { Badge } from '@/components/ui/badge';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { CsvButton, EmptyState, type AdminClientColumn } from '../admin-table';
import { PurgeDialog } from '../purge-dialog';

type Row = Schemas['PlatformWorkspaceDeletion'];

const stateOf = (d: Row) =>
    d.run_status === 'queued' || d.run_status === 'running'
        ? 'running'
        : d.run_status === 'failed'
          ? 'failed'
          : d.due
            ? 'due'
            : 'waiting';

/** One row per ended workspace; a due one has the button to delete it. */
export function WorkspaceDeletionList({ rows }: { rows: Row[] }) {
    const t = useT();
    const fmt = useFormatDateTime();
    const at = (iso: string) => (
        <span className="text-sm whitespace-nowrap text-muted-foreground">
            {fmt(iso)}
        </span>
    );
    const columns: AdminClientColumn<Row>[] = [
        {
            id: 'workspace',
            header: t('privacy.ended.columns.workspace'),
            hideable: false,
            sortValue: (d) => d.name,
            csv: (d) => d.name,
            cell: (d) => (
                <div className="min-w-0">
                    <Link
                        href={`/tenants/${d.tenant_id}`}
                        className="font-medium hover:underline"
                    >
                        {d.name}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                        {d.slug}
                    </div>
                </div>
            ),
        },
        {
            id: 'status',
            header: t('privacy.ended.columns.status'),
            sortValue: stateOf,
            csv: stateOf,
            cell: (d) => {
                const s = stateOf(d);
                return (
                    <Badge
                        variant={
                            s === 'due' || s === 'failed'
                                ? 'destructive'
                                : 'secondary'
                        }
                    >
                        {t(`privacy.ended.states.${s}`)}
                    </Badge>
                );
            },
        },
        {
            id: 'reason',
            header: t('privacy.ended.columns.reason'),
            sortValue: (d) => d.reason,
            csv: (d) => d.reason,
            cell: (d) => (
                <span className="text-sm">
                    {t(`privacy.ended.reasons.${d.reason}`)}
                </span>
            ),
        },
        {
            id: 'ended',
            header: t('privacy.ended.columns.ended'),
            sortValue: (d) => new Date(d.ended_at),
            csv: (d) => d.ended_at,
            cell: (d) => at(d.ended_at),
        },
        {
            id: 'delete-after',
            header: t('privacy.ended.columns.deleteAfter'),
            sortValue: (d) => new Date(d.delete_after),
            csv: (d) => d.delete_after,
            cell: (d) => at(d.delete_after),
        },
        {
            id: 'warned',
            header: t('privacy.ended.columns.warned'),
            sortValue: (d) => new Date(d.warned_at),
            csv: (d) => d.warned_at,
            cell: (d) => at(d.reminded_at ?? d.warned_at),
        },
        {
            id: 'kept',
            header: t('privacy.ended.columns.kept'),
            sortValue: (d) => String(d.keeps_records),
            csv: (d) => String(d.keeps_records),
            cell: (d) => (
                <span className="text-sm text-muted-foreground">
                    {t(
                        d.keeps_records
                            ? 'privacy.ended.keeps'
                            : 'privacy.ended.keepsNone',
                    )}
                </span>
            ),
        },
        {
            id: 'approve',
            header: '',
            hideable: false,
            cell: (d) =>
                d.due &&
                stateOf(d) !== 'running' && (
                    <PurgeDialog
                        kind="company"
                        targetId={d.tenant_id}
                        name={d.name}
                        back="/workspace-deletions"
                        ended
                    />
                ),
        },
    ];
    return (
        <ClientDataTable
            rows={rows}
            columns={columns}
            rowId={(d) => d.tenant_id}
            storageKey="admin:workspace-deletions"
            initialSort="delete-after"
            rowTestId="admin-workspace-deletion"
            searchText={(d) => `${d.name} ${d.slug}`}
            searchPlaceholder={t('table.search')}
            toolbar={
                <CsvButton
                    rows={rows}
                    columns={columns}
                    name="workspace-deletions"
                />
            }
            empty={
                <EmptyState
                    icon={<CalendarX2 />}
                    title={t('privacy.ended.empty')}
                />
            }
            noMatch={<EmptyState title={t('table.noMatch')} />}
        />
    );
}
