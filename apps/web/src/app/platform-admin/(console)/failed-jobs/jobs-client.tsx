'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { failedJobAction } from '../../admin-actions';
import {
    DetailSheet,
    EmptyState,
    Facts,
    ServerTable,
    StatusChips,
    type AdminColumn,
} from '../admin-table';

type Job = Schemas['PlatformFailedJob'];
const QUEUES = [
    'critical',
    'campaigns',
    'ai',
    'default',
    'bulk',
    'extensions',
] as const;

/** Background jobs of every company that ran out of retries. */
export function JobsList({
    rows,
    total,
    page,
    pageSize,
    tenants,
}: {
    rows: Job[];
    total: number;
    page: number;
    pageSize: number;
    /** Company names by id (the jobs carry ids only). */
    tenants: Record<string, string>;
}) {
    const t = useT();
    const fmt = useFormatDateTime();
    const router = useRouter();
    const askConfirm = useConfirm();
    const [open, setOpen] = useState<Job | null>(null);
    const [pending, start] = useTransition();
    const run = (jobs: Job[], action: 'retry' | 'delete', done?: () => void) =>
        start(async () => {
            for (const j of jobs)
                notify(await failedJobAction(j.queue, j.id, action));
            done?.();
            setOpen(null);
            router.refresh();
        });
    const ask = async (
        jobs: Job[],
        action: 'retry' | 'delete',
        done?: () => void,
    ) => {
        const many = jobs.length > 1;
        const ok = await askConfirm({
            title: many
                ? t(
                      action === 'retry'
                          ? 'failedJobs.retryManyTitle'
                          : 'failedJobs.deleteManyTitle',
                      { count: jobs.length },
                  )
                : t(
                      action === 'retry'
                          ? 'failedJobs.retryTitle'
                          : 'failedJobs.deleteTitle',
                  ),
            description: t(
                action === 'retry'
                    ? 'failedJobs.retryBody'
                    : 'failedJobs.deleteBody',
            ),
            confirmLabel: t(
                action === 'retry' ? 'failedJobs.retry' : 'failedJobs.delete',
            ),
            destructive: action === 'delete',
        });
        if (ok) run(jobs, action, done);
    };
    const columns: AdminColumn<Job>[] = [
        {
            id: 'type',
            header: t('failedJobs.columns.type'),
            hideable: false,
            csv: (j) => j.type,
            cell: (j) => <span className="font-mono text-xs">{j.type}</span>,
        },
        {
            id: 'company',
            header: t('billing.admin.subs.company'),
            csv: (j) => j.tenant_id,
            cell: (j) =>
                j.tenant_id ? (
                    <Link
                        href={`/tenants/${j.tenant_id}`}
                        className="text-sm hover:underline"
                    >
                        {tenants[j.tenant_id] ?? j.tenant_id.slice(0, 8)}
                    </Link>
                ) : (
                    <Badge variant="outline">{t('admin.jobs.platform')}</Badge>
                ),
        },
        {
            id: 'queue',
            header: t('failedJobs.columns.queue'),
            csv: (j) => j.queue,
            cell: (j) => (
                <Badge variant="outline">
                    {t(`failedJobs.queues.${j.queue}`)}
                </Badge>
            ),
        },
        {
            id: 'error',
            header: t('failedJobs.columns.error'),
            csv: (j) => j.last_error,
            cell: (j) => (
                <span
                    className="block max-w-md truncate text-xs text-destructive"
                    title={j.last_error}
                >
                    {j.last_error}
                </span>
            ),
        },
        {
            id: 'attempts',
            header: t('failedJobs.columns.attempts'),
            csv: (j) => j.retried,
            cell: (j) => (
                <span className="text-xs whitespace-nowrap text-muted-foreground">
                    {t('failedJobs.attempts', {
                        retried: j.retried,
                        max: j.max_retry,
                    })}
                </span>
            ),
        },
        {
            id: 'failedAt',
            header: t('failedJobs.columns.failedAt'),
            csv: (j) => j.failed_at,
            cell: (j) => (
                <span className="text-sm whitespace-nowrap text-muted-foreground">
                    {j.failed_at ? fmt(j.failed_at) : '—'}
                </span>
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
                rowId={(j) => `${j.queue}:${j.id}`}
                storageKey="failed-jobs"
                csvName="failed-jobs"
                rowTestId="failed-job-row"
                selectable
                onRowClick={setOpen}
                rowMenu={(j) => [
                    [
                        {
                            id: 'open',
                            label: t('admin.table.details'),
                            icon: Eye,
                            run: () => setOpen(j),
                        },
                        {
                            id: 'retry',
                            label: t('failedJobs.retry'),
                            icon: RotateCcw,
                            run: () => void ask([j], 'retry'),
                        },
                        {
                            id: 'delete',
                            label: t('failedJobs.delete'),
                            icon: Trash2,
                            run: () => void ask([j], 'delete'),
                        },
                    ],
                ]}
                bulkActions={(sel, clear) => {
                    const ids =
                        sel.mode === 'ids'
                            ? sel.ids
                            : rows
                                  .map((j) => `${j.queue}:${j.id}`)
                                  .filter((id) => !sel.exclude.includes(id));
                    const jobs = rows.filter((j) =>
                        ids.includes(`${j.queue}:${j.id}`),
                    );
                    return (
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={pending}
                            onClick={() => void ask(jobs, 'retry', clear)}
                        >
                            <RotateCcw /> {t('failedJobs.retry')}
                        </Button>
                    );
                }}
                toolbar={
                    <StatusChips
                        param="queue"
                        allLabel={t('failedJobs.allQueues')}
                        chips={QUEUES.map((q) => ({
                            value: q,
                            label: t(`failedJobs.queues.${q}`),
                        }))}
                    />
                }
                empty={
                    <EmptyState
                        icon={<ShieldCheck />}
                        title={t('failedJobs.empty')}
                        hint={t('failedJobs.emptyHint')}
                    />
                }
            />
            <DetailSheet
                open={open !== null}
                onOpenChange={(o) => !o && setOpen(null)}
                title={<span className="font-mono text-sm">{open?.type}</span>}
                description={open?.failed_at ? fmt(open.failed_at) : undefined}
                footer={
                    open && (
                        <>
                            <Button
                                variant="outline"
                                disabled={pending}
                                onClick={() => void ask([open], 'delete')}
                            >
                                <Trash2 /> {t('failedJobs.delete')}
                            </Button>
                            <Button
                                disabled={pending}
                                onClick={() => void ask([open], 'retry')}
                            >
                                <RotateCcw /> {t('failedJobs.retry')}
                            </Button>
                        </>
                    )
                }
            >
                {open && (
                    <>
                        <Facts
                            items={[
                                { label: 'ID', value: open.id, mono: true },
                                {
                                    label: t('failedJobs.columns.queue'),
                                    value: t(`failedJobs.queues.${open.queue}`),
                                },
                                {
                                    label: t('billing.admin.subs.company'),
                                    value: open.tenant_id
                                        ? (tenants[open.tenant_id] ??
                                          open.tenant_id)
                                        : t('admin.jobs.platform'),
                                },
                                {
                                    label: t('failedJobs.columns.attempts'),
                                    value: t('failedJobs.attempts', {
                                        retried: open.retried,
                                        max: open.max_retry,
                                    }),
                                },
                                ...Object.entries(open.refs).map(([k, v]) => ({
                                    label: k,
                                    value: v,
                                    mono: true,
                                })),
                            ]}
                        />
                        <pre className="max-h-80 overflow-auto rounded-xl bg-destructive/5 p-3 text-xs whitespace-pre-wrap text-destructive">
                            {open.last_error}
                        </pre>
                    </>
                )}
            </DetailSheet>
        </>
    );
}
