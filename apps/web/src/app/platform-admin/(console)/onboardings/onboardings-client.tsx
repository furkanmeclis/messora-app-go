'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
    Ban,
    Building2,
    Check,
    Circle,
    Eye,
    Loader2,
    RotateCcw,
    TriangleAlert,
    Workflow,
    X,
} from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { abandonText } from '@/lib/coexistence';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { onboardingAction, readOnboardingAction } from '../../admin-actions';
import {
    ClearFilters,
    DateRange,
    EmptyState,
    Facts,
    SearchBox,
    ServerTable,
    StatusChips,
    type AdminColumn,
} from '../admin-table';

type Onboarding = Schemas['PlatformOnboarding'];
type Stats = Schemas['PlatformOnboardingStats'];

const STEPS = ['exchange', 'claim', 'subscribe', 'register', 'finish'] as const;

export function OnboardingStatusBadge({
    status,
}: {
    status: Onboarding['status'];
}) {
    const t = useT();
    return (
        <Badge
            variant="outline"
            data-testid="onboarding-status"
            className={cn(
                status === 'completed' &&
                    'border-success/40 bg-success/10 text-success',
                status === 'failed' &&
                    'border-destructive/40 bg-destructive/10 text-destructive',
                status === 'running' &&
                    'border-primary/40 bg-primary/10 text-primary',
            )}
        >
            {t(`admin.onboardings.status.${status}`)}
        </Badge>
    );
}

/** The steps of an onboarding with where it stands. */
export function Timeline({ o }: { o: Onboarding }) {
    const t = useT();
    const items =
        o.timeline ??
        STEPS.map((s) => ({ step: s, state: 'pending' as const }));
    return (
        <ol className="relative grid gap-3" data-testid="onboarding-timeline">
            {items.map((it, i) => {
                const Icon =
                    it.state === 'done'
                        ? Check
                        : it.state === 'failed'
                          ? X
                          : it.state === 'running'
                            ? Loader2
                            : Circle;
                return (
                    <li
                        key={it.step}
                        className="flex items-start gap-3"
                        data-state={it.state}
                    >
                        <span
                            className={cn(
                                'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border text-xs',
                                it.state === 'done' &&
                                    'border-success/40 bg-success/10 text-success',
                                it.state === 'failed' &&
                                    'border-destructive/40 bg-destructive/10 text-destructive',
                                it.state === 'running' &&
                                    'border-primary/40 bg-primary/10 text-primary',
                                (it.state === 'pending' ||
                                    it.state === 'skipped') &&
                                    'text-muted-foreground',
                            )}
                        >
                            <Icon
                                className={cn(
                                    'size-3.5',
                                    it.state === 'running' && 'animate-spin',
                                )}
                            />
                        </span>
                        <div className="min-w-0">
                            <p className="text-sm font-medium">
                                {i + 1}.{' '}
                                {t(
                                    `admin.onboardings.steps.${it.step}.name` as MessageKey,
                                )}
                            </p>
                            <p className="text-xs text-muted-foreground">
                                {t(
                                    `admin.onboardings.steps.${it.step}.hint` as MessageKey,
                                )}
                            </p>
                            {it.state === 'failed' && o.error_message && (
                                <p className="mt-1 rounded-lg bg-destructive/5 px-2 py-1 font-mono text-xs text-destructive">
                                    {o.error_code}: {o.error_message}
                                </p>
                            )}
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}

/** Retry and abandon buttons of one onboarding. */
export function OnboardingActions({
    o,
    onDone,
}: {
    o: Onboarding;
    onDone?: (o: Onboarding) => void;
}) {
    const t = useT();
    const router = useRouter();
    const askConfirm = useConfirm();
    const [pending, start] = useTransition();
    const [checking, setChecking] = useState(false);
    const [reason, setReason] = useState('');
    const open = o.status === 'failed' || o.status === 'running';
    if (!open) return null;
    const run = (action: 'retry' | 'abandon') =>
        start(async () => {
            const r = await onboardingAction(
                o.id,
                action,
                reason.trim() || undefined,
            );
            if (notify(r)) {
                onDone?.(r.data);
                router.refresh();
            }
        });
    // The phone's data may have been requested since the page was opened.
    const abandon = async () => {
        setChecking(true);
        const now = await readOnboardingAction(o.id);
        setChecking(false);
        if (!now.ok) {
            notify(now);
            return;
        }
        if (
            await askConfirm({
                title: t('admin.onboardings.abandonTitle'),
                description: abandonText(t, now.data),
                confirmLabel: t('admin.onboardings.abandon'),
                destructive: true,
            })
        )
            run('abandon');
    };
    return (
        <div className="grid w-full gap-3">
            {o.status === 'failed' && !o.can_retry && (
                <p
                    className="text-xs text-muted-foreground"
                    data-testid="onboarding-code-required"
                >
                    {t('admin.onboardings.codeRequired')}
                </p>
            )}
            {o.cancel_loses_data && (
                <Alert data-testid="onboarding-loses-data">
                    <TriangleAlert />
                    <AlertDescription>
                        {t('admin.onboardings.losesData')}
                    </AlertDescription>
                </Alert>
            )}
            <div className="grid gap-1.5">
                <Label htmlFor="abandon-reason" className="text-xs">
                    {t('admin.onboardings.reason')}
                </Label>
                <Textarea
                    id="abandon-reason"
                    rows={2}
                    maxLength={300}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                />
            </div>
            <div className="flex flex-wrap justify-end gap-2">
                <Button
                    variant="outline"
                    disabled={pending || checking}
                    data-testid="onboarding-abandon"
                    onClick={abandon}
                >
                    <Ban /> {t('admin.onboardings.abandon')}
                </Button>
                <Button
                    disabled={pending || !o.can_retry}
                    data-testid="onboarding-retry"
                    onClick={() => run('retry')}
                >
                    {pending ? (
                        <Loader2 className="animate-spin" />
                    ) : (
                        <RotateCcw />
                    )}
                    {t('admin.onboardings.retry')}
                </Button>
            </div>
        </div>
    );
}

export function StatCards({ stats }: { stats: Stats }) {
    const t = useT();
    const cards: { key: keyof Stats; tone: string }[] = [
        { key: 'running', tone: 'text-primary' },
        { key: 'failed', tone: 'text-destructive' },
        { key: 'completed', tone: 'text-success' },
        { key: 'cancelled', tone: 'text-muted-foreground' },
    ];
    return (
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {cards.map((c) => (
                <div
                    key={c.key}
                    className="rounded-2xl border bg-card p-4 shadow-xs"
                    data-testid={`onboarding-stat-${c.key}`}
                >
                    <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        {t(`admin.onboardings.status.${c.key as 'running'}`)}
                    </p>
                    <p
                        className={cn(
                            'mt-1 text-2xl font-semibold tabular-nums',
                            c.tone,
                        )}
                    >
                        {String(stats[c.key])}
                    </p>
                </div>
            ))}
        </div>
    );
}

/** Every company's Embedded Signup onboardings. */
export function OnboardingList({
    rows,
    total,
    page,
    pageSize,
    stats,
}: {
    rows: Onboarding[];
    total: number;
    page: number;
    pageSize: number;
    stats: Stats;
}) {
    const t = useT();
    const router = useRouter();
    const fmt = useFormatDateTime();
    const columns: AdminColumn<Onboarding>[] = [
        {
            id: 'company',
            header: t('admin.onboardings.columns.company'),
            hideable: false,
            csv: (o) => o.tenant.name,
            cell: (o) => (
                <div className="min-w-0">
                    <Link
                        href={`/onboardings/${o.id}`}
                        className="font-medium hover:underline"
                    >
                        {o.tenant.name}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                        {o.tenant.slug}
                    </div>
                </div>
            ),
        },
        {
            id: 'waba',
            header: 'WABA',
            csv: (o) => o.waba_id,
            cell: (o) => (
                <div className="font-mono text-xs">
                    {o.waba_id}
                    {o.name && (
                        <div className="font-sans text-muted-foreground">
                            {o.name}
                        </div>
                    )}
                </div>
            ),
        },
        {
            id: 'phone',
            header: t('admin.onboardings.columns.phone'),
            csv: (o) => o.phone_number_id,
            cell: (o) => (
                <span className="font-mono text-xs">{o.phone_number_id}</span>
            ),
        },
        {
            id: 'step',
            header: t('admin.onboardings.columns.step'),
            csv: (o) => o.step,
            cell: (o) => (
                <span className="text-sm">
                    {o.step === 'done'
                        ? t('admin.onboardings.done')
                        : t(
                              `admin.onboardings.steps.${o.step}.name` as MessageKey,
                          )}
                </span>
            ),
        },
        {
            id: 'status',
            header: t('admin.onboardings.columns.status'),
            csv: (o) => o.status,
            cell: (o) => <OnboardingStatusBadge status={o.status} />,
        },
        {
            id: 'error',
            header: t('admin.onboardings.columns.error'),
            csv: (o) =>
                o.error_code ? `${o.error_code}: ${o.error_message ?? ''}` : '',
            cell: (o) =>
                o.error_code ? (
                    <span
                        className="block max-w-64 truncate font-mono text-xs text-destructive"
                        title={o.error_message ?? ''}
                    >
                        {o.error_code}
                    </span>
                ) : (
                    <span className="text-muted-foreground">—</span>
                ),
        },
        {
            id: 'attempts',
            header: t('admin.onboardings.columns.attempts'),
            className: 'text-right',
            csv: (o) => o.attempts,
            cell: (o) => <span className="tabular-nums">{o.attempts}</span>,
        },
        {
            id: 'updated',
            header: t('admin.onboardings.columns.updated'),
            csv: (o) => o.updated_at,
            cell: (o) => (
                <span className="text-sm whitespace-nowrap text-muted-foreground">
                    {fmt(o.updated_at)}
                </span>
            ),
        },
    ];
    return (
        <>
            <StatCards stats={stats} />
            <ServerTable
                rows={rows}
                total={total}
                page={page}
                pageSize={pageSize}
                columns={columns}
                rowId={(o) => o.id}
                storageKey="onboardings"
                csvName="onboardings"
                rowTestId="onboarding-row"
                onRowClick={(o) => router.push(`/onboardings/${o.id}`)}
                rowMenu={(o) => [
                    [
                        {
                            id: 'open',
                            label: t('admin.table.details'),
                            icon: Eye,
                            run: () => router.push(`/onboardings/${o.id}`),
                        },
                        {
                            id: 'tenant',
                            label: t('admin.onboardings.openCompany'),
                            icon: Building2,
                            run: () => router.push(`/tenants/${o.tenant.id}`),
                        },
                    ],
                ]}
                toolbar={
                    <>
                        <SearchBox
                            placeholder={t('admin.onboardings.search')}
                        />
                        <StatusChips
                            allLabel={t('admin.table.all')}
                            chips={[
                                {
                                    value: 'failed',
                                    label: t('admin.onboardings.status.failed'),
                                    tone: 'bad',
                                    count: stats.failed,
                                },
                                {
                                    value: 'running',
                                    label: t(
                                        'admin.onboardings.status.running',
                                    ),
                                    tone: 'default',
                                    count: stats.running,
                                },
                                {
                                    value: 'completed',
                                    label: t(
                                        'admin.onboardings.status.completed',
                                    ),
                                    tone: 'good',
                                    count: stats.completed,
                                },
                                {
                                    value: 'cancelled',
                                    label: t(
                                        'admin.onboardings.status.cancelled',
                                    ),
                                    tone: 'muted',
                                    count: stats.cancelled,
                                },
                            ]}
                        />
                        <DateRange />
                        <ClearFilters keys={['q', 'status', 'from', 'to']} />
                    </>
                }
                empty={
                    <EmptyState
                        icon={<Workflow />}
                        title={t('admin.onboardings.empty')}
                        hint={t('admin.onboardings.emptyHint')}
                    />
                }
            />
        </>
    );
}

/** One onboarding: facts, the step timeline and the actions. */
export function OnboardingDetail({ o }: { o: Onboarding }) {
    const t = useT();
    const fmt = useFormatDateTime();
    return (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <section className="rounded-2xl border bg-card p-5 shadow-xs">
                <h2 className="mb-4 font-semibold">
                    {t('admin.onboardings.timeline')}
                </h2>
                <Timeline o={o} />
            </section>
            <div className="grid content-start gap-5">
                <section className="rounded-2xl border bg-card p-5 shadow-xs">
                    <Facts
                        items={[
                            {
                                label: t('admin.onboardings.columns.company'),
                                value: (
                                    <Link
                                        href={`/tenants/${o.tenant.id}`}
                                        className="hover:underline"
                                    >
                                        {o.tenant.name}
                                    </Link>
                                ),
                            },
                            {
                                label: t('admin.onboardings.columns.status'),
                                value: (
                                    <OnboardingStatusBadge status={o.status} />
                                ),
                            },
                            { label: 'WABA', value: o.waba_id, mono: true },
                            {
                                label: t('admin.onboardings.columns.phone'),
                                value: o.phone_number_id,
                                mono: true,
                            },
                            {
                                label: t('admin.onboardings.business'),
                                value: o.business_id,
                                mono: true,
                            },
                            {
                                label: t('admin.onboardings.columns.attempts'),
                                value: String(o.attempts),
                            },
                            {
                                label: t('admin.onboardings.pin'),
                                value: o.pin_generated
                                    ? t('admin.onboardings.pinGenerated')
                                    : t('admin.onboardings.pinOwn'),
                            },
                            {
                                label: t('admin.onboardings.started'),
                                value: fmt(o.created_at),
                            },
                            {
                                label: t('admin.onboardings.columns.updated'),
                                value: fmt(o.updated_at),
                            },
                            {
                                label: t('admin.onboardings.completed'),
                                value: o.completed_at
                                    ? fmt(o.completed_at)
                                    : null,
                            },
                        ]}
                    />
                </section>
                {(o.status === 'failed' || o.status === 'running') && (
                    <section className="rounded-2xl border bg-card p-5 shadow-xs">
                        <h2 className="mb-3 font-semibold">
                            {t('admin.onboardings.actions')}
                        </h2>
                        <OnboardingActions o={o} />
                    </section>
                )}
            </div>
        </div>
    );
}
