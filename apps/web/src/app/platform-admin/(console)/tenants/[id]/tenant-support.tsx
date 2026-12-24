'use client';

import Link from 'next/link';
import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { DoorOpen, Eye, FileLock2, LifeBuoy, PencilLine } from 'lucide-react';
import { PriorityBadge } from '@/app/(panel)/support/support-client';
import { DataRequestStatusBadge } from '@/components/data-requests';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { adminStatus, statusVariant } from '@/lib/support';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { endSupportAction } from '../../../actions';
import { EmptyState } from '../../admin-table';
import { useNum } from '../../google/google-ui';
import { ToneBadge } from '../../ops-ui';
import { SlaState } from '../../tickets/inbox-client';

const waiting = (x: { status: string }) =>
    x.status === 'open' || x.status === 'pending';
/** Data requests that still wait, for us or for their job. */
const OPEN_REQUEST: Schemas['DataRequestStatus'][] = [
    'pending_approval',
    'queued',
    'running',
    'cooling_off',
    'failed',
];

/**
 * Everything about helping this company: what waits for us, its tickets,
 * who opened its panel and what it asked for its data.
 */
export function TenantSupport({
    tenant,
    tickets,
    sessions,
    requests,
}: {
    tenant: Schemas['PlatformTenantDetail'];
    tickets: Schemas['PlatformSupportTicket'][] | null;
    sessions: Schemas['SupportGrant'][] | null;
    requests: Schemas['DataRequest'][] | null;
}) {
    const t = useT();
    const when = useFormatDateTime();
    const num = useNum();
    const tiles = [
        {
            icon: LifeBuoy,
            label: t('company.support.waiting'),
            n: tickets?.filter(waiting).length,
        },
        {
            icon: DoorOpen,
            label: t('company.support.openSessions'),
            n: sessions?.filter((g) => g.active).length,
        },
        {
            icon: FileLock2,
            label: t('company.support.openRequests'),
            n: requests?.filter((r) => OPEN_REQUEST.includes(r.status)).length,
        },
    ];
    return (
        <div className="grid gap-6">
            <dl className="grid gap-3 sm:grid-cols-3">
                {tiles.map((x) => (
                    <div
                        key={x.label}
                        className="flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-xs"
                    >
                        <span
                            className={cn(
                                'flex size-10 shrink-0 items-center justify-center rounded-xl',
                                x.n
                                    ? 'bg-warning/10 text-warning'
                                    : 'bg-muted text-muted-foreground',
                            )}
                        >
                            <x.icon className="size-5" />
                        </span>
                        <div className="flex min-w-0 flex-col-reverse">
                            <dt className="text-sm text-muted-foreground">
                                {x.label}
                            </dt>
                            <dd className="text-2xl font-semibold tabular-nums">
                                {x.n === undefined ? '—' : num(x.n)}
                            </dd>
                        </div>
                    </div>
                ))}
            </dl>

            <Section
                title={t('company.support.tickets')}
                hint={t('company.support.ticketsHint')}
                rows={tickets}
                empty={t('company.support.noTickets')}
                icon={<LifeBuoy />}
                testId="company-tickets"
                action={
                    <Button asChild variant="outline" size="sm">
                        <Link
                            href={`/tickets?status=all&tenant_id=${tenant.id}`}
                        >
                            {t('company.support.allTickets')}
                        </Link>
                    </Button>
                }
            >
                {tickets?.map((x) => (
                    <li
                        key={x.id}
                        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-3"
                    >
                        <span className="min-w-0 flex-1 basis-64">
                            <Link
                                href={`/tickets/${x.id}`}
                                className="block truncate font-medium hover:underline"
                            >
                                {x.subject}
                            </Link>
                            <span
                                className="text-xs text-muted-foreground"
                                suppressHydrationWarning
                            >
                                {x.number} · {when(x.last_activity_at)}
                            </span>
                        </span>
                        <span className="flex flex-wrap items-center gap-2">
                            {waiting(x) && (
                                <SlaState
                                    s={
                                        x.first_responded_at
                                            ? x.sla.resolution
                                            : x.sla.first_response
                                    }
                                />
                            )}
                            <PriorityBadge priority={x.priority} />
                            <Badge variant={statusVariant(x.status)}>
                                {adminStatus(t, x.status)}
                            </Badge>
                        </span>
                    </li>
                ))}
            </Section>

            <div className="grid items-start gap-6 xl:grid-cols-2">
                <Section
                    title={t('company.support.sessions')}
                    hint={t('company.support.sessionsHint')}
                    rows={sessions}
                    empty={t('company.support.noSessions')}
                    icon={<DoorOpen />}
                    testId="company-sessions"
                >
                    {sessions?.map((g) => (
                        <SessionRow key={g.id} grant={g} />
                    ))}
                </Section>
                <Section
                    title={t('company.support.dataRequests')}
                    hint={t('company.support.dataRequestsHint')}
                    rows={requests}
                    empty={t('company.support.noDataRequests')}
                    icon={<FileLock2 />}
                    testId="company-data-requests"
                >
                    {requests?.map((r) => (
                        <li
                            key={r.id}
                            className="flex items-start justify-between gap-4 py-3"
                        >
                            <span className="min-w-0">
                                <Link
                                    href="/data-requests"
                                    className="block font-medium hover:underline"
                                >
                                    {t(`privacy.kinds.${r.kind}` as MessageKey)}
                                </Link>
                                <span
                                    className="text-xs text-muted-foreground"
                                    suppressHydrationWarning
                                >
                                    {when(r.created_at)}
                                </span>
                            </span>
                            <DataRequestStatusBadge status={r.status} />
                        </li>
                    ))}
                </Section>
            </div>
        </div>
    );
}

function Section({
    title,
    hint,
    rows,
    empty,
    icon,
    action,
    testId,
    children,
}: {
    title: string;
    hint: string;
    /** null: could not be read. */
    rows: unknown[] | null;
    empty: string;
    icon: React.ReactNode;
    action?: React.ReactNode;
    testId: string;
    children: React.ReactNode;
}) {
    const t = useT();
    return (
        <Card data-testid={testId}>
            <CardHeader className="flex flex-wrap items-start justify-between gap-3">
                <div className="grid min-w-0 flex-1 basis-56 gap-1">
                    <CardTitle className="text-base">{title}</CardTitle>
                    <CardDescription>{hint}</CardDescription>
                </div>
                {action}
            </CardHeader>
            <CardContent className="**:data-[testid=empty-state]:py-5">
                {rows === null || rows.length === 0 ? (
                    <EmptyState
                        icon={icon}
                        title={rows === null ? t('company.unavailable') : empty}
                    />
                ) : (
                    <ul className="divide-y text-sm">{children}</ul>
                )}
            </CardContent>
        </Card>
    );
}

/** One opening of the company's panel; an open one can be ended here. */
function SessionRow({ grant: g }: { grant: Schemas['SupportGrant'] }) {
    const t = useT();
    const router = useRouter();
    const when = useFormatDateTime();
    const [pending, start] = useTransition();
    const Access = g.read_only ? Eye : PencilLine;
    return (
        <li className="flex items-start gap-3 py-3">
            <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <Access className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block font-medium break-words">
                    {g.reason}
                </span>
                <span
                    className="text-xs break-words text-muted-foreground"
                    suppressHydrationWarning
                >
                    {g.admin.email} · {when(g.created_at)} ·{' '}
                    {g.read_only
                        ? t('company.support.readOnly')
                        : t('company.support.write')}
                </span>
            </span>
            {g.active ? (
                <span className="flex flex-wrap items-center justify-end gap-2">
                    <ToneBadge level="info">
                        {t('company.support.active')}
                    </ToneBadge>
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() =>
                            start(async () => {
                                if (notify(await endSupportAction(g.id)))
                                    router.refresh();
                            })
                        }
                    >
                        {t('platform.support.end')}
                    </Button>
                </span>
            ) : (
                <ToneBadge level="none">{t('company.support.ended')}</ToneBadge>
            )}
        </li>
    );
}
