'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { RotateCw, Webhook } from 'lucide-react';
import {
    ClientDataTable,
    type ClientColumn,
} from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { reprocessCallbackAction } from '../../../card-actions';
import { DetailSheet, EmptyState, Facts } from '../../admin-table';

type Row = Schemas['PaytrCallback'];

const TONE: Record<Row['outcome'], string> = {
    processed: 'border-success/40 bg-success/10 text-success',
    duplicate: 'text-muted-foreground',
    rejected: 'border-destructive/40 bg-destructive/10 text-destructive',
    failed: 'border-warning/50 bg-warning/10 text-warning',
    unknown_order: 'border-warning/50 bg-warning/10 text-warning',
};

/** The callback log with the payload and a re-process action. */
export function CallbacksTable({
    rows,
    filtered,
}: {
    rows: Row[];
    /** A filter is on: an empty list then means "no match". */
    filtered: boolean;
}) {
    const t = useT();
    const fmtDate = useFormatDateTime();
    const router = useRouter();
    const [pending, start] = useTransition();
    const [shown, setShown] = useState<Row | null>(null);
    const canReprocess = (r: Row) =>
        r.hash_ok && (r.outcome === 'failed' || r.outcome === 'unknown_order');
    const reprocess = (r: Row) =>
        start(async () => {
            const res = await reprocessCallbackAction(r.id);
            if (
                notify(
                    res.ok
                        ? {
                              ...res,
                              message: t('cards.admin.callbacks.reprocessed', {
                                  outcome: t(
                                      `cards.admin.callbacks.outcomes.${res.data.outcome}`,
                                  ),
                              }),
                          }
                        : res,
                )
            ) {
                router.refresh();
            }
        });
    const columns: ClientColumn<Row>[] = [
        {
            id: 'received',
            header: t('cards.admin.callbacks.received'),
            cell: (r) => fmtDate(r.received_at),
            sortValue: (r) => r.received_at,
        },
        {
            id: 'order',
            header: t('cards.admin.callbacks.order'),
            cell: (r) => (
                <span className="font-mono text-xs">{r.merchant_oid}</span>
            ),
            sortValue: (r) => r.merchant_oid,
        },
        {
            id: 'company',
            header: t('cards.admin.callbacks.company'),
            cell: (r) => r.tenant?.name ?? '—',
            sortValue: (r) => r.tenant?.name ?? '',
        },
        {
            id: 'status',
            header: t('cards.admin.callbacks.status'),
            cell: (r) =>
                r.status === 'success' || r.status === 'failed'
                    ? t(`cards.admin.callbacks.statuses.${r.status}`)
                    : r.status || '—',
        },
        {
            id: 'amount',
            header: t('cards.admin.callbacks.amount'),
            // PayTR's own words: what it says it collected, in what.
            cell: (r) =>
                r.total
                    ? `${r.total} ${String(r.payload.currency || 'TL')}`
                    : '—',
            sortValue: (r) => Number(r.total ?? 0),
        },
        {
            id: 'hash',
            header: t('cards.admin.callbacks.hash'),
            cell: (r) => (
                <Badge
                    variant="outline"
                    className={cn(!r.hash_ok && 'text-destructive')}
                >
                    {r.hash_ok
                        ? t('cards.admin.callbacks.hashOk')
                        : t('cards.admin.callbacks.hashBad')}
                </Badge>
            ),
        },
        {
            id: 'ip',
            header: t('cards.admin.callbacks.ip'),
            cell: (r) => (
                <span
                    className={cn(
                        'font-mono text-xs',
                        !r.ip_allowed && 'text-destructive',
                    )}
                >
                    {r.remote_ip}
                </span>
            ),
            defaultHidden: true,
        },
        {
            id: 'outcome',
            header: t('cards.admin.callbacks.outcome'),
            cell: (r) => (
                <Badge
                    variant="outline"
                    className={TONE[r.outcome]}
                    data-testid="callback-outcome"
                    data-outcome={r.outcome}
                    title={r.error || undefined}
                >
                    {t(`cards.admin.callbacks.outcomes.${r.outcome}`)}
                </Badge>
            ),
            sortValue: (r) => r.outcome,
        },
    ];
    return (
        <>
            <ClientDataTable
                rows={rows}
                columns={columns}
                rowId={(r) => r.id}
                storageKey="admin-paytr-callbacks"
                initialSort="-received"
                rowTestId="paytr-callback"
                empty={
                    filtered ? (
                        <EmptyState title={t('table.noMatch')} />
                    ) : (
                        <EmptyState
                            icon={<Webhook />}
                            title={t('cards.admin.callbacks.empty')}
                            hint={t('cards.admin.callbacks.emptyHint')}
                        />
                    )
                }
                onRowClick={setShown}
                rowActions={(r) => (
                    <div className="flex gap-1">
                        <Button
                            size="xs"
                            variant="ghost"
                            onClick={() => setShown(r)}
                        >
                            {t('cards.admin.callbacks.payload')}
                        </Button>
                        {canReprocess(r) && (
                            <Button
                                size="xs"
                                variant="outline"
                                disabled={pending}
                                onClick={() => reprocess(r)}
                                data-testid="reprocess-callback"
                            >
                                <RotateCw />
                                {t('cards.admin.callbacks.reprocess')}
                            </Button>
                        )}
                    </div>
                )}
            />
            <DetailSheet
                open={shown !== null}
                onOpenChange={(o) => !o && setShown(null)}
                title={
                    <span className="font-mono text-sm">
                        {shown?.merchant_oid}
                    </span>
                }
                description={shown?.tenant?.name}
                footer={
                    shown &&
                    canReprocess(shown) && (
                        <Button
                            variant="outline"
                            disabled={pending}
                            onClick={() => reprocess(shown)}
                        >
                            <RotateCw />
                            {t('cards.admin.callbacks.reprocess')}
                        </Button>
                    )
                }
            >
                {shown && (
                    <>
                        <Facts
                            items={[
                                {
                                    label: t('cards.admin.callbacks.outcome'),
                                    value: t(
                                        `cards.admin.callbacks.outcomes.${shown.outcome}`,
                                    ),
                                },
                                {
                                    label: t('cards.admin.callbacks.received'),
                                    value: fmtDate(shown.received_at),
                                },
                                {
                                    label: t('cards.admin.callbacks.status'),
                                    value:
                                        shown.status === 'success' ||
                                        shown.status === 'failed'
                                            ? t(
                                                  `cards.admin.callbacks.statuses.${shown.status}`,
                                              )
                                            : shown.status || '—',
                                },
                                {
                                    label: t('cards.admin.callbacks.hash'),
                                    value: shown.hash_ok
                                        ? t('cards.admin.callbacks.hashOk')
                                        : t('cards.admin.callbacks.hashBad'),
                                },
                                {
                                    label: t('cards.admin.callbacks.ip'),
                                    value: shown.remote_ip,
                                    mono: true,
                                },
                            ]}
                        />
                        {shown.error && (
                            <p className="text-sm text-destructive">
                                {shown.error}
                            </p>
                        )}
                        <pre
                            className="max-h-96 overflow-auto rounded-lg bg-muted p-3 text-xs"
                            data-testid="callback-payload"
                        >
                            {JSON.stringify(shown.payload, null, 2)}
                        </pre>
                    </>
                )}
            </DetailSheet>
        </>
    );
}
