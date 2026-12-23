'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Eye, UserRound, UserRoundX } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import type { Schemas } from '@/lib/types';
import {
    CsvButton,
    DetailDialog,
    EmptyState,
    type AdminClientColumn,
} from '../admin-table';

type Deletion = Schemas['AccountDeletion'];
type Row = Schemas['PlatformAccountDeletion'];

/** The deletions as a table; a row opens its details in a dialog. */
export function AccountDeletionList({ rows }: { rows: Row[] }) {
    const t = useT();
    const fmt = useFormatDateTime();
    const [open, setOpen] = useState<Row | null>(null);
    const person = (d: Row) =>
        d.status === 'completed' ? t('privacy.accounts.erased') : d.name;
    const columns: AdminClientColumn<Row>[] = [
        {
            id: 'person',
            header: t('privacy.accounts.columns.person'),
            hideable: false,
            sortValue: (d) => person(d),
            csv: (d) => person(d),
            cell: (d) => (
                <div className="min-w-0">
                    {d.status === 'completed' ? (
                        <span className="font-medium text-muted-foreground">
                            {person(d)}
                        </span>
                    ) : (
                        <Link
                            href={`/users/${d.user_id}`}
                            className="font-medium hover:underline"
                        >
                            {d.name}
                        </Link>
                    )}
                    {d.email && (
                        <div className="text-xs text-muted-foreground">
                            {d.email}
                        </div>
                    )}
                </div>
            ),
        },
        {
            id: 'status',
            header: t('privacy.accounts.columns.status'),
            sortValue: (d) => d.status,
            csv: (d) => d.status,
            cell: (d) => <AccountDeletionBadge status={d.status} />,
        },
        {
            id: 'workspaces',
            header: t('privacy.accounts.columns.workspaces'),
            csv: (d) => d.workspaces.map((w) => w.name).join(', '),
            cell: (d) => (
                <span className="text-sm">
                    {d.workspaces.map((w) => w.name).join(', ') || '—'}
                </span>
            ),
        },
        {
            id: 'requested',
            header: t('privacy.accounts.requested'),
            sortValue: (d) => new Date(d.requested_at),
            csv: (d) => d.requested_at,
            cell: (d) => (
                <span className="text-sm whitespace-nowrap text-muted-foreground">
                    {fmt(d.requested_at)}
                </span>
            ),
        },
        {
            id: 'scheduled',
            header: t('privacy.accounts.scheduledFor'),
            sortValue: (d) => new Date(d.scheduled_for),
            csv: (d) => d.scheduled_for,
            cell: (d) => (
                <span className="text-sm whitespace-nowrap text-muted-foreground">
                    {fmt(d.scheduled_for)}
                </span>
            ),
        },
    ];
    return (
        <>
            <ClientDataTable
                rows={rows}
                columns={columns}
                rowId={(d) => d.id}
                storageKey="admin:account-deletions"
                initialSort="-requested"
                rowTestId="admin-account-deletion"
                searchText={(d) =>
                    `${d.name} ${d.email ?? ''} ${d.workspaces.map((w) => w.name).join(' ')}`
                }
                searchPlaceholder={t('table.search')}
                onRowClick={setOpen}
                rowMenu={(d) => [
                    [
                        {
                            id: 'open',
                            label: t('admin.table.details'),
                            icon: Eye,
                            run: () => setOpen(d),
                        },
                    ],
                ]}
                toolbar={
                    <CsvButton
                        rows={rows}
                        columns={columns}
                        name="account-deletions"
                    />
                }
                empty={
                    <EmptyState
                        icon={<UserRoundX />}
                        title={t('privacy.accounts.empty')}
                    />
                }
                noMatch={<EmptyState title={t('table.noMatch')} />}
            />
            <DetailDialog
                open={open !== null}
                onOpenChange={(o) => !o && setOpen(null)}
                title={
                    open && (
                        <span className="flex flex-wrap items-center gap-2">
                            {person(open)}
                            <AccountDeletionBadge status={open.status} />
                        </span>
                    )
                }
                description={open?.email ?? undefined}
                footer={
                    open &&
                    open.status !== 'completed' && (
                        <Button size="sm" variant="outline" asChild>
                            <Link href={`/users/${open.user_id}`}>
                                <UserRound />
                                {t('privacy.accounts.openAccount')}
                            </Link>
                        </Button>
                    )
                }
            >
                {open && (
                    <>
                        <AccountDeletionDetails deletion={open} />
                        {open.reason && (
                            <p className="text-sm text-muted-foreground">
                                “{open.reason}”
                            </p>
                        )}
                        {open.error && (
                            <p className="text-sm text-destructive">
                                {t('privacy.accounts.error', {
                                    attempts: open.attempts,
                                })}{' '}
                                {open.error}
                            </p>
                        )}
                    </>
                )}
            </DetailDialog>
        </>
    );
}

/** An account deletion's status as a badge. */
export function AccountDeletionBadge({ status }: { status: string }) {
    const t = useT();
    const variant =
        status === 'failed'
            ? 'destructive'
            : status === 'scheduled' || status === 'running'
              ? 'secondary'
              : 'outline';
    return (
        <Badge
            variant={variant}
            data-testid="account-deletion-status"
            data-status={status}
        >
            {t(`privacy.accounts.statuses.${status}` as MessageKey)}
        </Badge>
    );
}

/** The dates, the client and the workspace decisions of one deletion. */
export function AccountDeletionDetails({
    deletion: d,
}: {
    deletion: Deletion;
}) {
    const t = useT();
    const fmt = useFormatDateTime();
    const rows: [string, string][] = [
        [t('privacy.accounts.requested'), fmt(d.requested_at)],
        [t('privacy.accounts.scheduledFor'), fmt(d.scheduled_for)],
        [t('privacy.accounts.client'), d.client],
    ];
    if (d.cancelled_at)
        rows.push([
            t('privacy.accounts.cancelled'),
            `${fmt(d.cancelled_at)} · ${t(`privacy.accounts.cancelledBy.${d.cancelled_by ?? 'user'}` as MessageKey)}`,
        ]);
    if (d.completed_at)
        rows.push([t('privacy.accounts.completed'), fmt(d.completed_at)]);
    return (
        <div className="grid gap-2 text-sm">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                {rows.map(([k, v]) => (
                    <div key={k} className="contents">
                        <dt className="text-muted-foreground">{k}</dt>
                        <dd>{v}</dd>
                    </div>
                ))}
            </dl>
            {d.workspaces.length > 0 && (
                <ul className="grid gap-1">
                    {d.workspaces.map((w) => (
                        <li
                            key={w.tenant_id}
                            className="flex flex-wrap items-center gap-2"
                        >
                            <span className="font-medium">{w.name}</span>
                            <Badge variant="outline">
                                {t(
                                    `account.deletion.actions.${w.action}` as MessageKey,
                                )}
                            </Badge>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
