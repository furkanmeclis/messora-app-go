'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LifeBuoy, Mail } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { Badge } from '@/components/ui/badge';
import { useLocale, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import {
    PRIORITIES,
    STATUSES,
    statusVariant,
    adminStatus,
    categoryName,
    type SupportLocale,
} from '@/lib/support';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { EmptyState, FilterSelect, useUrlParams } from '../admin-table';

const SOURCES = ['panel', 'feedback', 'email'] as const;

export function categoryLabelOf(
    categories: Schemas['SupportCategory'][],
    locale: SupportLocale,
) {
    return (key: string) => {
        const c = categories.find((x) => x.key === key);
        if (!c) return key;
        return categoryName(c, locale);
    };
}

/** One SLA timer as a small coloured label. */
export function SlaState({
    s,
    label,
}: {
    s: Schemas['SupportSLAState'];
    label?: string;
}) {
    const t = useT();
    const fmt = useFormatDateTime();
    if (s.state === 'none')
        return <span className="text-muted-foreground">—</span>;
    const time = s.due_at ? fmt(s.due_at) : '';
    return (
        <span
            className={cn(
                'text-xs whitespace-nowrap',
                s.state === 'breached' && 'font-medium text-destructive',
                s.state === 'due_soon' &&
                    'font-medium text-amber-600 dark:text-amber-400',
                s.state === 'missed' && 'text-destructive',
                s.state === 'met' && 'text-emerald-600 dark:text-emerald-400',
                s.state === 'running' && 'text-muted-foreground',
            )}
            data-testid="sla-state"
            data-state={s.state}
        >
            {label && <span className="text-muted-foreground">{label}: </span>}
            {t(`support.admin.sla.${s.state}` as MessageKey, { time })}
        </span>
    );
}

/** The inbox's extra filters (category, source, priority, assignee). */
export function TicketSelects({
    categories,
    admins,
}: {
    categories: Schemas['SupportCategory'][];
    admins: Schemas['SupportPerson'][];
}) {
    const t = useT();
    const locale = useLocale();
    const label = categoryLabelOf(categories, locale);
    return (
        <>
            <FilterSelect
                param="category"
                label={t('support.admin.inbox.anyCategory')}
                options={categories.map((c) => ({
                    value: c.key,
                    label: label(c.key),
                }))}
            />
            <FilterSelect
                param="source"
                label={t('support.admin.inbox.anySource')}
                testId="inbox-source"
                options={SOURCES.map((s) => ({
                    value: s,
                    label: t(`support.admin.inbox.source.${s}`),
                }))}
            />
            <FilterSelect
                param="priority"
                label={t('support.admin.inbox.anyPriority')}
                options={PRIORITIES.map((p) => ({
                    value: p,
                    label: t(`support.priority.${p}`),
                }))}
            />
            <FilterSelect
                param="assignee"
                label={t('support.admin.inbox.anyAssignee')}
                options={[
                    { value: 'me', label: t('support.admin.inbox.me') },
                    { value: 'none', label: t('support.admin.inbox.none') },
                    ...admins.map((a) => ({ value: a.id, label: a.name })),
                ]}
            />
        </>
    );
}

/** The support inbox's table; its filters live in the page's filter bar. */
export function InboxClient({
    list,
    categories,
}: {
    list: Schemas['PlatformSupportTicketList'];
    categories: Schemas['SupportCategory'][];
}) {
    const t = useT();
    const locale = useLocale();
    const router = useRouter();
    const fmt = useFormatDateTime();
    const { set } = useUrlParams();
    const label = categoryLabelOf(categories, locale);
    return (
        <ClientDataTable
            rows={list.tickets}
            rowId={(x) => x.id}
            storageKey="platform-support-tickets"
            initialSort="-updated"
            rowTestId="inbox-row"
            onRowClick={(x) => router.push(`/tickets/${x.id}`)}
            empty={
                <EmptyState
                    icon={<LifeBuoy />}
                    title={t('support.admin.inbox.empty')}
                />
            }
            columns={[
                {
                    id: 'subject',
                    header: t('support.admin.inbox.columns.subject'),
                    hideable: false,
                    sortValue: (x) => x.subject,
                    cell: (x) => (
                        <div className="min-w-0">
                            <Link
                                href={`/tickets/${x.id}`}
                                className="font-medium hover:underline"
                                onClick={(e) => e.stopPropagation()}
                            >
                                {x.subject}
                            </Link>
                            <div className="font-mono text-xs text-muted-foreground">
                                {x.number}
                            </div>
                        </div>
                    ),
                },
                {
                    id: 'company',
                    header: t('support.admin.inbox.columns.company'),
                    sortValue: (x) =>
                        x.tenant?.name ?? x.requester?.email ?? '',
                    cell: (x) =>
                        x.tenant ? (
                            <button
                                type="button"
                                className="text-left hover:underline"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    set({ tenant_id: x.tenant!.id });
                                }}
                            >
                                {x.tenant.name}
                                <div className="text-xs text-muted-foreground">
                                    {x.created_by?.name ?? '—'}
                                </div>
                            </button>
                        ) : (
                            <div className="min-w-0">
                                <Badge variant="secondary">
                                    <Mail />
                                    {x.inbound_address ??
                                        t('support.admin.email.badge')}
                                </Badge>
                                <div className="truncate text-xs text-muted-foreground">
                                    {x.requester?.name
                                        ? `${x.requester.name} · `
                                        : ''}
                                    {x.requester?.email}
                                </div>
                            </div>
                        ),
                },
                {
                    id: 'status',
                    header: t('support.admin.inbox.columns.status'),
                    sortValue: (x) => STATUSES.indexOf(x.status),
                    cell: (x) => (
                        <Badge variant={statusVariant(x.status)}>
                            {adminStatus(t, x.status)}
                        </Badge>
                    ),
                },
                {
                    id: 'priority',
                    header: t('support.admin.inbox.columns.priority'),
                    sortValue: (x) => PRIORITIES.indexOf(x.priority),
                    cell: (x) => (
                        <Badge
                            variant={
                                x.priority === 'high'
                                    ? 'destructive'
                                    : 'outline'
                            }
                        >
                            {t(`support.priority.${x.priority}`)}
                        </Badge>
                    ),
                },
                {
                    id: 'category',
                    header: t('support.admin.inbox.columns.category'),
                    sortValue: (x) => label(x.category),
                    cell: (x) => label(x.category),
                },
                {
                    id: 'assignee',
                    header: t('support.admin.inbox.columns.assignee'),
                    sortValue: (x) => x.assignee?.name ?? '',
                    cell: (x) => x.assignee?.name ?? '—',
                },
                {
                    id: 'sla',
                    header: t('support.admin.inbox.columns.sla'),
                    sortValue: (x) =>
                        x.sla.first_response.state === 'breached' ||
                        x.sla.resolution.state === 'breached'
                            ? 0
                            : new Date(
                                  x.sla.first_response.due_at ??
                                      x.sla.resolution.due_at ??
                                      0,
                              ).getTime(),
                    cell: (x) => (
                        <div className="grid">
                            <SlaState
                                s={x.sla.first_response}
                                label={t('support.admin.sla.firstResponse')}
                            />
                            <SlaState
                                s={x.sla.resolution}
                                label={t('support.admin.sla.resolution')}
                            />
                        </div>
                    ),
                },
                {
                    id: 'updated',
                    header: t('support.admin.inbox.columns.updated'),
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
