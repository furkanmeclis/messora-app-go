'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ListFilter, Search, X } from 'lucide-react';
import { useRealtimeEvents } from '@/components/realtime';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { Segmented } from '@/components/ui/segmented';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useT } from '@/i18n/client';
import {
    activeFilters,
    inboxFiltersHref,
    withoutFilter,
    type FilterKey,
    type InboxFilterState,
} from '@/lib/inbox-filters';
import type { Schemas } from '@/lib/types';
import { departmentPresenceAction } from '../departments/actions';
import { PersonAvatar } from '../departments/person-avatar';
import { useInboxDepartments } from './departments-context';

const ANY = '__any__';
const EVERYONE = 'everyone';

/** The head of the list: whose conversations, search, and one panel with
 * every other filter. What is on shows as chips that can be taken off. */
export function InboxFilters({
    title,
    unreadTotal,
    filters,
}: {
    title: string;
    unreadTotal: number;
    filters: InboxFilterState;
}) {
    const t = useT();
    const router = useRouter();
    const ctx = useInboxDepartments();
    const [text, setText] = useState(filters.q);
    const typed = text.trim();
    // What is typed goes along with every change, sent or not.
    const go = (patch: Partial<InboxFilterState>) =>
        router.replace(inboxFiltersHref({ ...filters, q: typed, ...patch }));
    const base = inboxFiltersHref({ ...filters, q: typed });

    // Search as you type (after a short pause).
    useEffect(() => {
        if (typed === filters.q) return;
        const id = setTimeout(() => router.replace(base), 300);
        return () => clearTimeout(id);
    }, [typed, filters.q, base, router]);

    const on = activeFilters(filters);
    const labels: Record<FilterKey, string> = {
        status: t(
            filters.status === 'closed'
                ? 'inbox.filters.closed'
                : 'inbox.filters.anyStatus',
        ),
        unread: t('inbox.filters.unread'),
        window: filters.window ? t(WINDOWS[filters.window]) : '',
        ai: filters.ai ? t(AI[filters.ai]) : '',
        department:
            ctx?.departments.find((d) => d.id === filters.department)?.name ??
            t('inbox.filters.department'),
    };
    return (
        <div className="space-y-3 border-b p-3">
            <div className="flex h-8 items-center justify-between gap-2">
                <h1 className="text-lg font-semibold">{title}</h1>
                {unreadTotal > 0 && (
                    <Badge
                        className="rounded-full"
                        aria-label={t('inbox.list.unread', {
                            count: unreadTotal,
                        })}
                    >
                        {unreadTotal}
                    </Badge>
                )}
            </div>
            <Segmented
                fill
                className="[&_button]:px-1.5 [&_button]:text-xs"
                aria-label={t('inbox.filters.assignee')}
                value={filters.assignee || EVERYONE}
                onValueChange={(v) =>
                    go({
                        assignee:
                            v === EVERYONE
                                ? ''
                                : (v as InboxFilterState['assignee']),
                    })
                }
                options={[
                    { value: EVERYONE, label: t('inbox.filters.all') },
                    { value: 'me', label: t('inbox.filters.mine') },
                    {
                        value: 'unassigned',
                        label: t('inbox.filters.unassigned'),
                    },
                ]}
            />
            <div className="flex gap-2">
                <form
                    role="search"
                    className="relative flex-1"
                    onSubmit={(e) => {
                        e.preventDefault();
                        router.replace(base);
                    }}
                >
                    <Label htmlFor="inbox-search" className="sr-only">
                        {t('inbox.filters.searchLabel')}
                    </Label>
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        id="inbox-search"
                        value={text}
                        maxLength={100}
                        data-search
                        className="pl-8"
                        placeholder={t('inbox.filters.searchPlaceholder')}
                        onChange={(e) => setText(e.target.value)}
                    />
                </form>
                <Popover>
                    <PopoverTrigger asChild>
                        <Button
                            variant="outline"
                            size="icon"
                            className="relative"
                            aria-label={t('inbox.filters.button')}
                            title={t('inbox.filters.button')}
                            data-testid="inbox-filters"
                        >
                            <ListFilter />
                            {on.length > 0 && (
                                <span className="absolute -top-1.5 -right-1.5 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground tabular-nums">
                                    {on.length}
                                </span>
                            )}
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent
                        align="end"
                        className="w-80 max-w-[calc(100vw-2rem)] space-y-4"
                    >
                        <FilterFields filters={filters} go={go} />
                    </PopoverContent>
                </Popover>
            </div>
            {on.length > 0 && (
                <div
                    className="flex flex-wrap items-center gap-1.5"
                    data-testid="active-filters"
                >
                    {on.map((k) => (
                        <Link
                            key={k}
                            replace
                            href={inboxFiltersHref(
                                withoutFilter({ ...filters, q: typed }, k),
                            )}
                            aria-label={t('inbox.filters.remove', {
                                name: labels[k],
                            })}
                            data-testid={`active-filter-${k}`}
                            className="inline-flex max-w-full items-center gap-1 rounded-full bg-primary/10 py-1 pr-1.5 pl-2.5 text-xs font-medium text-primary outline-none hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            <span className="truncate">{labels[k]}</span>
                            <X className="size-3 shrink-0" />
                        </Link>
                    ))}
                    {on.length > 1 && (
                        <Link
                            replace
                            href={inboxFiltersHref(
                                withoutFilter({ ...filters, q: typed }),
                            )}
                            className="px-1 text-xs text-muted-foreground hover:text-foreground"
                        >
                            {t('inbox.filters.clear')}
                        </Link>
                    )}
                </div>
            )}
        </div>
    );
}

const WINDOWS = {
    open: 'inbox.filters.windowOpen',
    closing: 'inbox.filters.windowClosing',
    closed: 'inbox.filters.windowClosed',
} as const;
const AI = {
    ai: 'inbox.ai.filters.ai',
    waiting_human: 'inbox.ai.filters.waiting',
} as const;

function FilterFields({
    filters,
    go,
}: {
    filters: InboxFilterState;
    go: (patch: Partial<InboxFilterState>) => void;
}) {
    const t = useT();
    const ctx = useInboxDepartments();
    const departments = !ctx
        ? []
        : ctx.me.readAll
          ? ctx.departments
          : ctx.departments.filter((d) => ctx.me.departments.includes(d.id));
    const select = (
        label: string,
        value: string,
        any: string,
        options: [string, string][],
        onChange: (v: string) => void,
    ) => (
        <div className="space-y-1.5">
            <div className="text-xs text-muted-foreground">{label}</div>
            <Select
                value={value || ANY}
                onValueChange={(v) => onChange(v === ANY ? '' : v)}
            >
                <SelectTrigger className="w-full" aria-label={label}>
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value={ANY}>{any}</SelectItem>
                    {options.map(([v, l]) => (
                        <SelectItem key={v} value={v}>
                            {l}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    );
    return (
        <>
            <div className="space-y-1.5">
                <div className="text-xs text-muted-foreground">
                    {t('inbox.filters.status')}
                </div>
                <Segmented
                    fill
                    aria-label={t('inbox.filters.status')}
                    value={filters.status}
                    onValueChange={(status) => go({ status })}
                    options={[
                        { value: 'open', label: t('inbox.filters.open') },
                        { value: 'closed', label: t('inbox.filters.closed') },
                        { value: 'all', label: t('inbox.filters.all') },
                    ]}
                />
            </div>
            <label className="flex items-center justify-between gap-3 text-sm">
                {t('inbox.filters.onlyUnread')}
                <Switch
                    checked={filters.unread}
                    onCheckedChange={(unread) => go({ unread })}
                />
            </label>
            {departments.length > 0 && (
                <div className="space-y-3">
                    {select(
                        t('inbox.filters.department'),
                        filters.department,
                        ctx?.me.readAll
                            ? t('inbox.filters.anyDepartment')
                            : t('departments.inbox.all'),
                        departments.map((d) => [d.id, d.name]),
                        (department) => go({ department }),
                    )}
                    {filters.department && (
                        <DepartmentPeople
                            key={filters.department}
                            id={filters.department}
                        />
                    )}
                </div>
            )}
            {select(
                t('inbox.filters.window'),
                filters.window,
                t('inbox.filters.any'),
                Object.entries(WINDOWS).map(([v, k]) => [v, t(k)]),
                (v) => go({ window: v as InboxFilterState['window'] }),
            )}
            {select(
                t('inbox.ai.filters.label'),
                filters.ai,
                t('inbox.filters.any'),
                Object.entries(AI).map(([v, k]) => [v, t(k)]),
                (v) => go({ ai: v as InboxFilterState['ai'] }),
            )}
        </>
    );
}

/** Who is in the chosen department now, and how much they have open. */
function DepartmentPeople({ id }: { id: string }) {
    const t = useT();
    const [people, setPeople] = useState<Schemas['DepartmentPresence'][]>([]);
    const load = useCallback(
        () =>
            departmentPresenceAction(id).then((r) => {
                if (r.ok) setPeople(r.data);
            }),
        [id],
    );
    useEffect(() => void load(), [load]);
    useRealtimeEvents((channel, e) => {
        if (
            e.type === 'presence.updated' &&
            channel.endsWith(`inbox:department:${id}`)
        )
            void load();
    });
    if (people.length === 0) return null;
    return (
        <ul
            className="max-h-40 space-y-2 overflow-y-auto text-sm"
            data-testid="department-people"
        >
            {people.map((m) => (
                <li key={m.user_id} className="flex items-center gap-2">
                    <PersonAvatar name={m.name} status={m.status} size="sm" />
                    <span className="min-w-0 flex-1 truncate">{m.name}</span>
                    <span className="text-xs text-muted-foreground">
                        {t(`departments.status.${m.status}`)} ·{' '}
                        <span className="tabular-nums">{m.open_count}</span>
                    </span>
                </li>
            ))}
        </ul>
    );
}
