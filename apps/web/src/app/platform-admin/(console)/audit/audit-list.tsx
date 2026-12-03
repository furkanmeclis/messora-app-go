'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Copy, Eye, Filter, ScrollText } from 'lucide-react';
import { AuditAction } from '@/components/audit-action';
import { useFormatDateTime } from '@/components/display-preferences';
import { auditAction } from '@/i18n/audit-actions';
import { useLocale, useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import {
    ClearFilters,
    DateRange,
    DetailSheet,
    EmptyState,
    Facts,
    FilterSelect,
    SearchBox,
    ServerTable,
    useUrlParams,
    type AdminColumn,
} from '../admin-table';

type Entry = Schemas['PlatformAuditLog'];

/** Short one-line form of an entry's changes. */
export function summarize(changes: Record<string, unknown>): string {
    return Object.entries(changes)
        .map(([k, v]) => {
            if (Array.isArray(v) && v.length === 2)
                return `${k}: ${String(v[0])} → ${String(v[1])}`;
            return `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`;
        })
        .join(' · ');
}

const AREAS = [
    'tenant.',
    'domain.',
    'support.',
    'user.',
    'plan.',
    'billing.',
    'platform.',
    'tech_provider.',
] as const;

/** The audit trail of platform admins. */
export function AuditList({
    rows,
    total,
    page,
    pageSize,
    compact = false,
}: {
    rows: Entry[];
    total: number;
    page: number;
    pageSize: number;
    /** Embedded (e.g. a plan's history): no filters. */
    compact?: boolean;
}) {
    const t = useT();
    const locale = useLocale();
    const fmt = useFormatDateTime();
    const { set } = useUrlParams();
    const [open, setOpen] = useState<Entry | null>(null);
    const columns: AdminColumn<Entry>[] = [
        {
            id: 'when',
            header: t('platform.audit.columns.when'),
            csv: (e) => e.occurred_at,
            cell: (e) => (
                <span className="text-sm whitespace-nowrap text-muted-foreground">
                    {fmt(e.occurred_at)}
                </span>
            ),
        },
        {
            id: 'who',
            header: t('platform.audit.columns.who'),
            csv: (e) => e.actor_email,
            cell: (e) => (
                <div className="text-sm">
                    {e.actor_email ?? '—'}
                    {e.ip && (
                        <div className="text-xs text-muted-foreground">
                            {e.ip}
                        </div>
                    )}
                </div>
            ),
        },
        {
            id: 'action',
            header: t('platform.audit.columns.action'),
            hideable: false,
            csv: (e) => e.action,
            cell: (e) => <AuditAction code={e.action} />,
        },
        {
            id: 'company',
            header: t('platform.audit.columns.company'),
            csv: (e) => e.tenant?.slug,
            cell: (e) =>
                e.tenant ? (
                    <Link
                        href={`/tenants/${e.tenant.id}`}
                        className="text-sm hover:underline"
                    >
                        {e.tenant.slug}
                    </Link>
                ) : (
                    <span className="text-muted-foreground">—</span>
                ),
        },
        {
            id: 'details',
            header: t('platform.audit.columns.details'),
            csv: (e) => JSON.stringify(e.changes),
            cell: (e) => (
                <div
                    className="max-w-md truncate text-xs text-muted-foreground"
                    title={summarize(e.changes)}
                >
                    {summarize(e.changes)}
                </div>
            ),
        },
    ];
    return (
        <>
            <ServerTable
                rows={rows}
                total={total}
                page={page}
                pageSize={pageSize}
                columns={columns}
                rowId={(e) => e.id}
                storageKey={compact ? 'audit-compact' : 'audit'}
                csvName={compact ? undefined : 'platform-audit'}
                rowTestId="platform-audit-row"
                onRowClick={setOpen}
                rowMenu={(e) => [
                    [
                        {
                            id: 'open',
                            label: t('admin.table.details'),
                            icon: Eye,
                            run: () => setOpen(e),
                        },
                        ...(compact
                            ? []
                            : [
                                  {
                                      id: 'filter',
                                      label: t('admin.audit.filterAction'),
                                      icon: Filter,
                                      run: () => set({ action: e.action }),
                                  },
                              ]),
                        {
                            id: 'copy',
                            label: t('admin.table.copyId'),
                            icon: Copy,
                            run: () => void navigator.clipboard.writeText(e.id),
                        },
                    ],
                ]}
                toolbar={
                    compact ? undefined : (
                        <>
                            <SearchBox placeholder={t('admin.audit.search')} />
                            <FilterSelect
                                param="action"
                                label={t('admin.audit.allAreas')}
                                options={AREAS.map((a) => ({
                                    value: a,
                                    label: t(
                                        `admin.audit.areas.${a.slice(0, -1)}` as Parameters<
                                            typeof t
                                        >[0],
                                    ),
                                }))}
                            />
                            <DateRange />
                            <ClearFilters
                                keys={['q', 'action', 'from', 'to']}
                            />
                        </>
                    )
                }
                empty={
                    <EmptyState
                        icon={<ScrollText />}
                        title={t('platform.audit.empty')}
                    />
                }
            />
            <DetailSheet
                open={open !== null}
                onOpenChange={(o) => !o && setOpen(null)}
                title={
                    open && (auditAction(locale, open.action) ?? open.action)
                }
                description={open ? fmt(open.occurred_at) : undefined}
            >
                {open && (
                    <>
                        <Facts
                            items={[
                                {
                                    label: t('platform.audit.columns.action'),
                                    value: open.action,
                                    mono: true,
                                },
                                {
                                    label: t('platform.audit.columns.who'),
                                    value: open.actor_email,
                                },
                                { label: 'IP', value: open.ip, mono: true },
                                {
                                    label: t('platform.audit.columns.company'),
                                    value: open.tenant?.slug,
                                },
                                {
                                    label: t('admin.audit.entity'),
                                    value: open.entity_type
                                        ? `${open.entity_type}${open.entity_id ? ' · ' + open.entity_id : ''}`
                                        : null,
                                    mono: true,
                                },
                            ]}
                        />
                        <pre className="max-h-96 overflow-auto rounded-xl bg-muted p-3 text-xs">
                            {JSON.stringify(open.changes, null, 2)}
                        </pre>
                    </>
                )}
            </DetailSheet>
        </>
    );
}
