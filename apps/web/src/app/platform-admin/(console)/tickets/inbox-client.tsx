'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Mail, Search } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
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

type Filters = {
    status: string;
    category: string;
    priority: string;
    assignee: string;
    tenant: string;
    source: string;
    q: string;
};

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

export function InboxClient({
    list,
    categories,
    admins,
    filters,
}: {
    list: Schemas['PlatformSupportTicketList'];
    categories: Schemas['SupportCategory'][];
    admins: Schemas['SupportPerson'][];
    filters: Filters;
}) {
    const t = useT();
    const locale = useLocale();
    const router = useRouter();
    const fmt = useFormatDateTime();
    const [q, setQ] = useState(filters.q);
    const label = categoryLabelOf(categories, locale);
    const go = (change: Partial<Filters>) => {
        const f = { ...filters, q, ...change };
        const p = new URLSearchParams();
        p.set('status', f.status || 'all');
        if (f.category) p.set('category', f.category);
        if (f.priority) p.set('priority', f.priority);
        if (f.assignee) p.set('assignee', f.assignee);
        if (f.tenant) p.set('tenant_id', f.tenant);
        if (f.source) p.set('source', f.source);
        if (f.q.trim()) p.set('q', f.q.trim());
        router.push(`/tickets?${p}`);
    };
    const any = '_';
    return (
        <div className="grid gap-4">
            <nav className="flex flex-wrap gap-2" data-testid="inbox-status">
                {[...STATUSES, 'all'].map((s) => (
                    <button
                        key={s}
                        type="button"
                        onClick={() => go({ status: s })}
                        className={cn(
                            'rounded-full border px-3 py-1 text-sm',
                            filters.status === s
                                ? 'border-primary bg-primary/10 text-primary'
                                : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        {s === 'all'
                            ? t('support.admin.inbox.all')
                            : `${adminStatus(t, s)} · ${list.counts[s as keyof typeof list.counts]}`}
                    </button>
                ))}
            </nav>
            <ClientDataTable
                rows={list.tickets}
                rowId={(x) => x.id}
                storageKey="platform-support-tickets"
                initialSort="-updated"
                rowTestId="inbox-row"
                onRowClick={(x) => router.push(`/tickets/${x.id}`)}
                toolbar={
                    <div className="flex flex-wrap items-center gap-2">
                        <form
                            className="flex items-center gap-2"
                            onSubmit={(e) => {
                                e.preventDefault();
                                go({});
                            }}
                        >
                            <Input
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                placeholder={t('support.admin.inbox.search')}
                                className="h-8 w-56"
                                aria-label={t('support.admin.inbox.search')}
                            />
                            <Button type="submit" size="sm" variant="outline">
                                <Search />
                                {t('support.admin.inbox.apply')}
                            </Button>
                        </form>
                        <Select
                            value={filters.category || any}
                            onValueChange={(v) =>
                                go({ category: v === any ? '' : v })
                            }
                        >
                            <SelectTrigger size="sm" className="w-40">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={any}>
                                    {t('support.admin.inbox.anyCategory')}
                                </SelectItem>
                                {categories.map((c) => (
                                    <SelectItem key={c.key} value={c.key}>
                                        {label(c.key)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Select
                            value={filters.source || any}
                            onValueChange={(v) =>
                                go({ source: v === any ? '' : v })
                            }
                        >
                            <SelectTrigger
                                size="sm"
                                className="w-36"
                                data-testid="inbox-source"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={any}>
                                    {t('support.admin.inbox.anySource')}
                                </SelectItem>
                                {SOURCES.map((s) => (
                                    <SelectItem key={s} value={s}>
                                        {t(`support.admin.inbox.source.${s}`)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Select
                            value={filters.priority || any}
                            onValueChange={(v) =>
                                go({ priority: v === any ? '' : v })
                            }
                        >
                            <SelectTrigger size="sm" className="w-36">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={any}>
                                    {t('support.admin.inbox.anyPriority')}
                                </SelectItem>
                                {PRIORITIES.map((p) => (
                                    <SelectItem key={p} value={p}>
                                        {t(`support.priority.${p}`)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Select
                            value={filters.assignee || any}
                            onValueChange={(v) =>
                                go({ assignee: v === any ? '' : v })
                            }
                        >
                            <SelectTrigger size="sm" className="w-44">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={any}>
                                    {t('support.admin.inbox.anyAssignee')}
                                </SelectItem>
                                <SelectItem value="me">
                                    {t('support.admin.inbox.me')}
                                </SelectItem>
                                <SelectItem value="none">
                                    {t('support.admin.inbox.none')}
                                </SelectItem>
                                {admins.map((a) => (
                                    <SelectItem key={a.id} value={a.id}>
                                        {a.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                }
                empty={
                    <p className="p-10 text-center text-sm text-muted-foreground">
                        {t('support.admin.inbox.empty')}
                    </p>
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
                                        go({ tenant: x.tenant!.id });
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
        </div>
    );
}
