'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    AlarmClock,
    Check,
    Clock,
    Hand,
    Inbox,
    ListFilter,
    Mail,
    Search,
    UserRound,
    UserRoundX,
    X,
} from 'lucide-react';
import { useRealtimeEvents } from '@/components/realtime';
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
import {
    useInboxCounts,
    useWaitingHuman,
} from '@/hooks/use-unread-conversations';
import { useT } from '@/i18n/client';
import {
    activeFilters,
    inboxFiltersHref,
    withoutFilter,
    type FilterKey,
    type InboxFilterState,
} from '@/lib/inbox-filters';
import { badge } from '@/lib/notifications';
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
    people,
    filters,
    team,
}: {
    title: string;
    /** The button beside the title (the team's workload). */
    team?: React.ReactNode;
    /** Whose conversations can be looked at (who sees everyone's). */
    people: { id: string; name: string }[];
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
    // The address changed the search (a notification, Back): it wins over
    // what is in the box, which would otherwise be searched for again.
    const [shown, setShown] = useState(filters.q);
    if (filters.q !== shown) {
        setShown(filters.q);
        if (filters.q !== typed) setText(filters.q);
    }

    // Search as you type (after a short pause).
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
    useEffect(() => () => clearTimeout(timer.current), []);
    const search = (v: string) => {
        setText(v);
        clearTimeout(timer.current);
        timer.current = setTimeout(
            () => router.replace(inboxFiltersHref({ ...filters, q: v.trim() })),
            300,
        );
    };

    const waitingHuman = useWaitingHuman();
    // The numbers are of the open conversations.
    const counts = useInboxCounts(filters.status === 'open');
    const on = activeFilters(filters);
    const labels: Record<FilterKey, string> = {
        status: t(
            filters.status === 'closed'
                ? 'inbox.filters.closed'
                : 'inbox.filters.anyStatus',
        ),
        window: filters.window ? t(WINDOWS[filters.window]) : '',
        ai: filters.ai ? t(AI[filters.ai]) : '',
        person:
            people.find((p) => p.id === filters.assignee)?.name ??
            t('inbox.filters.person'),
        department:
            ctx?.departments.find((d) => d.id === filters.department)?.name ??
            t('inbox.filters.department'),
    };
    return (
        <div className="space-y-3 border-b p-3">
            <div className="flex items-center justify-between gap-2">
                <h1 className="text-lg leading-8 font-semibold">{title}</h1>
                {team}
            </div>
            <Segmented
                fill
                className="gap-0.5 [&_button]:h-auto [&_button]:min-h-8 [&_button]:min-w-0 [&_button]:flex-auto [&_button]:gap-1 [&_button]:px-1 [&_button]:text-[11.5px]! [&_svg]:size-3.5!"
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
                    {
                        value: EVERYONE,
                        icon: <Inbox className="text-primary" />,
                        label: (
                            <TabLabel n={counts?.all}>
                                {t('inbox.filters.all')}
                            </TabLabel>
                        ),
                    },
                    {
                        value: 'me',
                        icon: (
                            <UserRound className="text-teal-600 dark:text-teal-400" />
                        ),
                        label: (
                            <TabLabel n={counts?.mine}>
                                {t('inbox.filters.mine')}
                            </TabLabel>
                        ),
                    },
                    {
                        value: 'unassigned',
                        icon: (
                            <UserRoundX className="text-orange-600 dark:text-orange-400" />
                        ),
                        label: (
                            <TabLabel n={counts?.unassigned}>
                                {t('inbox.filters.unassigned')}
                            </TabLabel>
                        ),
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
                        onChange={(e) => search(e.target.value)}
                    />
                </form>
                <Popover modal>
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
                        aria-label={t('inbox.filters.button')}
                    >
                        <FilterFields
                            filters={filters}
                            people={people}
                            go={go}
                        />
                    </PopoverContent>
                </Popover>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
                <QuickFilter
                    on={filters.ai === 'waiting_human'}
                    onClick={() =>
                        go({
                            ai:
                                filters.ai === 'waiting_human'
                                    ? ''
                                    : 'waiting_human',
                            waiting: false,
                            overdue: false,
                            status: 'open',
                        })
                    }
                    title={t('inbox.ai.filters.waitingHint')}
                    testId="filter-waiting-human"
                    icon={
                        <Hand className="text-orange-600 dark:text-orange-400" />
                    }
                >
                    {t('inbox.ai.filters.waiting')}
                    {waitingHuman > 0 && (
                        <span
                            className="rounded-full bg-amber-500/15 px-1.5 font-semibold text-amber-700 tabular-nums dark:text-amber-400"
                            data-testid="waiting-human-count"
                        >
                            {badge(waitingHuman)}
                        </span>
                    )}
                </QuickFilter>
                <QuickFilter
                    on={filters.waiting}
                    onClick={() =>
                        go({
                            waiting: !filters.waiting,
                            overdue: false,
                            status: 'open',
                        })
                    }
                    title={t('inbox.filters.waitingHint')}
                    testId="filter-waiting"
                    icon={
                        <Clock className="text-amber-600 dark:text-amber-400" />
                    }
                >
                    {t('inbox.filters.waiting')}
                </QuickFilter>
                <QuickFilter
                    on={filters.overdue}
                    onClick={() =>
                        go({
                            overdue: !filters.overdue,
                            waiting: false,
                            status: 'open',
                        })
                    }
                    title={t('inbox.filters.overdueHint')}
                    testId="filter-overdue"
                    icon={<AlarmClock className="text-destructive" />}
                >
                    {t('inbox.filters.overdue')}
                </QuickFilter>
                <QuickFilter
                    on={filters.unread}
                    onClick={() => go({ unread: !filters.unread })}
                    testId="filter-unread"
                    icon={<Mail className="text-primary" />}
                >
                    {t('inbox.filters.unread')}
                </QuickFilter>
                {filters.waiting && (
                    <QuickFilter
                        on={filters.auto}
                        onClick={() => go({ auto: !filters.auto })}
                        title={t('inbox.filters.autoRepliesHint')}
                        testId="filter-auto-replies"
                    >
                        {t('inbox.filters.autoReplies')}
                    </QuickFilter>
                )}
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

/** A tab's name and how many conversations it holds; the name alone while
 * the number is not known. */
function TabLabel({
    n,
    children,
}: {
    n: number | undefined;
    children: React.ReactNode;
}) {
    return (
        <span className="min-w-0 leading-tight">
            {children}
            {n !== undefined && (
                <>
                    {' '}
                    <span
                        className="font-semibold tabular-nums"
                        data-testid="tab-count"
                    >
                        {badge(n) || '0'}
                    </span>
                </>
            )}
        </span>
    );
}

/** A filter used all day, one click away. */
function QuickFilter({
    on,
    icon,
    onClick,
    title,
    testId,
    children,
}: {
    on: boolean;
    onClick: () => void;
    title?: string;
    testId: string;
    icon?: React.ReactNode;
    children: React.ReactNode;
}) {
    return (
        <button
            type="button"
            aria-pressed={on}
            title={title}
            data-testid={testId}
            onClick={onClick}
            className="inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs text-muted-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary/40 aria-pressed:bg-primary/10 aria-pressed:font-medium aria-pressed:text-primary pointer-coarse:h-9 pointer-coarse:px-3.5 [&_svg]:size-3"
        >
            {on ? <Check aria-hidden /> : icon}
            {children}
        </button>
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
    people,
    go,
}: {
    filters: InboxFilterState;
    people: { id: string; name: string }[];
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
                    onValueChange={(status) =>
                        go({
                            status,
                            waiting: filters.waiting && status === 'open',
                            overdue: filters.overdue && status === 'open',
                            ai:
                                filters.ai === 'waiting_human' &&
                                status !== 'open'
                                    ? ''
                                    : filters.ai,
                        })
                    }
                    options={[
                        { value: 'open', label: t('inbox.filters.open') },
                        { value: 'closed', label: t('inbox.filters.closed') },
                        { value: 'all', label: t('inbox.filters.all') },
                    ]}
                />
            </div>
            {people.length > 0 &&
                select(
                    t('inbox.filters.person'),
                    people.some((p) => p.id === filters.assignee)
                        ? filters.assignee
                        : '',
                    t('inbox.filters.any'),
                    people.map((p) => [p.id, p.name]),
                    (assignee) => go({ assignee }),
                )}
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
                (v) =>
                    go({
                        ai: v as InboxFilterState['ai'],
                        // Only open conversations wait.
                        ...(v === 'waiting_human' ? { status: 'open' } : {}),
                    }),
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
