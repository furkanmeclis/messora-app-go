'use client';

import { useId, useState } from 'react';
import {
    ChevronDown,
    History,
    MessageCircle,
    MoreHorizontal,
    Pencil,
    Plus,
    Search,
    Trash2,
} from 'lucide-react';
import { useDisplayPrefs } from '@/components/display-preferences';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { useT } from '@/i18n/client';
import { threadTitle, type AssistantThread } from '@/lib/assistant';
import {
    findThreads,
    groupThreads,
    threadAt,
    threadTime,
} from '@/lib/assistant-threads';
import { cn } from '@/lib/utils';

/** The icon of a chat on its tile. */
export function ThreadIcon({ className }: { className?: string }) {
    return (
        <span
            aria-hidden
            className={cn(
                'flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary',
                className,
            )}
        >
            <MessageCircle className="size-4" />
        </span>
    );
}

/** What stands at the end of a chat's row: when it was, or that it waits. */
export function ThreadWhen({
    thread,
    className,
}: {
    thread: AssistantThread;
    className?: string;
}) {
    const t = useT();
    const prefs = useDisplayPrefs();
    return thread.waiting ? (
        <span
            className={cn('flex shrink-0 items-center', className)}
            data-testid="assistant-thread-waiting"
        >
            <span aria-hidden className="size-2 rounded-full bg-destructive" />
            <span className="sr-only">{t('assistant.list.waiting')}</span>
        </span>
    ) : (
        <span
            className={cn(
                'shrink-0 text-[11px] text-muted-foreground tabular-nums',
                className,
            )}
        >
            {threadTime(threadAt(thread), prefs)}
        </span>
    );
}

/** The chats by day; each row opens its chat. */
export function ThreadGroups({
    threads,
    current,
    onOpen,
    actions,
}: {
    threads: AssistantThread[];
    current: string | null;
    onOpen: (id: string) => void;
    /** Renames and deletes from the row's menu. */
    actions?: {
        edit: (thread: AssistantThread) => void;
        remove: (thread: AssistantThread) => void;
    };
}) {
    const t = useT();
    const id = useId();
    const prefs = useDisplayPrefs();
    return groupThreads(threads, prefs).map((g) => (
        <section key={g.key} aria-labelledby={`${id}-${g.key}`}>
            <h2
                id={`${id}-${g.key}`}
                className="px-2 pt-3 pb-1 text-xs font-medium text-muted-foreground"
            >
                {t(`assistant.list.${g.key}`)}
            </h2>
            <ul>
                {g.threads.map((th) => {
                    const name = threadTitle(th, t('assistant.untitled'));
                    return (
                        <li key={th.id} className="group/item relative">
                            <button
                                type="button"
                                aria-current={th.id === current || undefined}
                                onClick={() => onOpen(th.id)}
                                className={cn(
                                    'flex h-10 w-full items-center gap-2.5 rounded-xl px-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring',
                                    th.id === current && 'bg-accent',
                                    (th.id === current || th.waiting) &&
                                        'font-medium',
                                )}
                            >
                                <ThreadIcon />
                                <span className="min-w-0 flex-1 truncate">
                                    {name}
                                </span>
                                <ThreadWhen
                                    thread={th}
                                    className={cn(
                                        actions &&
                                            'group-focus-within/item:invisible group-hover/item:invisible pointer-coarse:mr-7',
                                    )}
                                />
                            </button>
                            {actions && (
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <button
                                            type="button"
                                            aria-label={t(
                                                'assistant.list.actions',
                                                { name },
                                            )}
                                            className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-md p-1 text-muted-foreground opacity-0 outline-none group-hover/item:opacity-100 hover:bg-background focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:opacity-100 pointer-coarse:opacity-100"
                                        >
                                            <MoreHorizontal className="size-4" />
                                        </button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                        <DropdownMenuItem
                                            onSelect={() => actions.edit(th)}
                                        >
                                            <Pencil /> {t('assistant.rename')}
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                            variant="destructive"
                                            onSelect={() => actions.remove(th)}
                                        >
                                            <Trash2 /> {t('assistant.remove')}
                                        </DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            )}
                        </li>
                    );
                })}
            </ul>
        </section>
    ));
}

/** The chats behind one button: the side panel and narrow screens. */
export function ThreadMenu({
    threads,
    current,
    onOpen,
}: {
    threads: AssistantThread[];
    current: AssistantThread | undefined;
    /** null: a new chat. */
    onOpen: (id: string | null) => void;
}) {
    const t = useT();
    const prefs = useDisplayPrefs();
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const found = findThreads(threads, search, prefs.locale);
    const pick = (id: string | null) => {
        setOpen(false);
        onOpen(id);
    };
    return (
        // modal: the message box of a chat that finishes loading cannot take the
        // focus and close the list.
        <Popover
            modal
            open={open}
            onOpenChange={(o) => {
                setOpen(o);
                if (o) setSearch('');
            }}
        >
            <PopoverTrigger asChild>
                <Button
                    variant="ghost"
                    size="sm"
                    className="max-w-full min-w-0 shrink gap-1.5"
                    data-testid="assistant-threads"
                >
                    <History className="size-4" />
                    <span className="truncate">
                        {current
                            ? threadTitle(current, t('assistant.untitled'))
                            : t('assistant.threads')}
                    </span>
                    <ChevronDown className="size-3.5 opacity-60" />
                </Button>
            </PopoverTrigger>
            <PopoverContent
                aria-label={t('assistant.threads')}
                className="flex max-h-[min(30rem,var(--radix-popover-content-available-height))] w-80 max-w-[calc(100vw-2rem)] flex-col p-2"
            >
                <label className="flex h-10 shrink-0 items-center gap-2 rounded-xl bg-muted px-3 focus-within:ring-2 focus-within:ring-ring">
                    <Search
                        aria-hidden
                        className="size-4 shrink-0 text-muted-foreground"
                    />
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        aria-label={t('assistant.list.search')}
                        placeholder={t('assistant.list.search')}
                        className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
                    />
                </label>
                <div className="min-h-0 flex-1 overflow-y-auto">
                    {found.length === 0 && (
                        <p
                            role="status"
                            className="px-2 py-3 text-xs text-muted-foreground"
                        >
                            {t(
                                threads.length === 0
                                    ? 'assistant.noThreads'
                                    : 'assistant.list.noMatch',
                            )}
                        </p>
                    )}
                    <ThreadGroups
                        threads={found}
                        current={current?.id ?? null}
                        onOpen={pick}
                    />
                </div>
                <button
                    type="button"
                    onClick={() => pick(null)}
                    className="mt-1 flex h-10 shrink-0 items-center gap-2.5 rounded-xl px-2 text-left text-sm font-medium text-primary outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <span
                        aria-hidden
                        className="flex size-7 items-center justify-center rounded-lg bg-primary/10"
                    >
                        <Plus className="size-4" />
                    </span>
                    {t('assistant.newChat')}
                </button>
            </PopoverContent>
        </Popover>
    );
}
