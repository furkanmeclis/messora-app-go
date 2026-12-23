'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Building2, Eye, LifeBuoy, Power } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { endSupportAction } from '../../actions';
import {
    CsvButton,
    DetailDialog,
    EmptyState,
    Facts,
    type AdminClientColumn,
} from '../admin-table';
import { EndSupport } from './end-support';

type Grant = Schemas['SupportGrant'];

/** Support sessions: who opened which company's panel, why and when. */
export function SupportList({ rows }: { rows: Grant[] }) {
    const t = useT();
    const router = useRouter();
    const fmt = useFormatDateTime();
    const [open, setOpen] = useState<Grant | null>(null);
    const [pending, start] = useTransition();
    const columns: AdminClientColumn<Grant>[] = [
        {
            id: 'company',
            header: t('platform.support.columns.company'),
            hideable: false,
            sortValue: (g) => g.tenant.name,
            csv: (g) => g.tenant.name,
            cell: (g) => (
                <Link
                    href={`/tenants/${g.tenant.id}`}
                    className="font-medium hover:underline"
                >
                    {g.tenant.name}
                </Link>
            ),
        },
        {
            id: 'admin',
            header: t('platform.support.columns.admin'),
            sortValue: (g) => g.admin.email,
            csv: (g) => g.admin.email,
            cell: (g) => <span className="text-sm">{g.admin.email}</span>,
        },
        {
            id: 'reason',
            header: t('platform.support.columns.reason'),
            csv: (g) => g.reason,
            cell: (g) => (
                <span className="block max-w-72 truncate text-sm">
                    {g.reason}
                </span>
            ),
        },
        {
            id: 'access',
            header: t('platform.support.columns.access'),
            csv: (g) => (g.read_only ? 'read_only' : 'write'),
            cell: (g) => (
                <div className="flex flex-wrap gap-1">
                    <Badge variant="outline">
                        {g.read_only
                            ? t('platform.support.readOnly')
                            : t('platform.support.write')}
                    </Badge>
                    {g.active && <Badge>{t('platform.support.active')}</Badge>}
                </div>
            ),
        },
        {
            id: 'window',
            header: t('platform.support.columns.window'),
            sortValue: (g) => g.created_at,
            csv: (g) => g.created_at,
            cell: (g) => (
                <span className="text-sm whitespace-nowrap text-muted-foreground tabular-nums">
                    {fmt(g.created_at)} – {fmt(g.ended_at ?? g.expires_at)}
                </span>
            ),
        },
    ];
    const endMany = (ids: string[], clear: () => void) =>
        start(async () => {
            const live = ids.filter(
                (id) => rows.find((g) => g.id === id)?.active,
            );
            for (const id of live) notify(await endSupportAction(id));
            clear();
            router.refresh();
        });
    return (
        <>
            <ClientDataTable
                rows={rows}
                columns={columns}
                rowId={(g) => g.id}
                storageKey="admin:support"
                initialSort="-window"
                selectable
                rowTestId="support-row"
                searchText={(g) =>
                    `${g.tenant.name} ${g.tenant.slug} ${g.admin.email} ${g.reason}`
                }
                searchPlaceholder={t('table.search')}
                onRowClick={setOpen}
                rowActions={(g) => (g.active ? <EndSupport id={g.id} /> : null)}
                rowMenu={(g) => [
                    [
                        {
                            id: 'open',
                            label: t('admin.table.details'),
                            icon: Eye,
                            run: () => setOpen(g),
                        },
                    ],
                ]}
                bulkActions={(ids, clear) => (
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() => endMany(ids, clear)}
                    >
                        <Power /> {t('admin.support.endSelected')}
                    </Button>
                )}
                toolbar={
                    <CsvButton
                        rows={rows}
                        columns={columns}
                        name="support-sessions"
                    />
                }
                empty={
                    <EmptyState
                        icon={<LifeBuoy />}
                        title={t('platform.support.empty')}
                    />
                }
                noMatch={<EmptyState title={t('table.noMatch')} />}
            />
            <DetailDialog
                open={open !== null}
                onOpenChange={(o) => !o && setOpen(null)}
                title={open?.tenant.name}
                description={open?.reason}
                footer={
                    open && (
                        <>
                            <Button size="sm" variant="ghost" asChild>
                                <Link href={`/tenants/${open.tenant.id}`}>
                                    <Building2 />
                                    {t('support.admin.ticket.openCompany')}
                                </Link>
                            </Button>
                            {open.active && (
                                <EndSupport
                                    id={open.id}
                                    onEnded={() => setOpen(null)}
                                />
                            )}
                        </>
                    )
                }
            >
                {open && (
                    <Facts
                        items={[
                            {
                                label: t('support.admin.ticket.status'),
                                value: (
                                    <Badge
                                        variant={
                                            open.active ? 'default' : 'outline'
                                        }
                                    >
                                        {open.active
                                            ? t('platform.support.active')
                                            : t('admin.support.ended')}
                                    </Badge>
                                ),
                            },
                            {
                                label: t('platform.support.columns.admin'),
                                value: `${open.admin.name} · ${open.admin.email}`,
                            },
                            {
                                label: t('platform.support.columns.access'),
                                value: open.read_only
                                    ? t('platform.support.readOnly')
                                    : t('platform.support.write'),
                            },
                            {
                                label: t('admin.support.opened'),
                                value: fmt(open.created_at),
                            },
                            {
                                label: t('admin.support.expires'),
                                value: fmt(open.expires_at),
                            },
                            ...(open.ended_at
                                ? [
                                      {
                                          label: t('admin.support.ended'),
                                          value: fmt(open.ended_at),
                                      },
                                  ]
                                : []),
                        ]}
                    />
                )}
            </DetailDialog>
        </>
    );
}
