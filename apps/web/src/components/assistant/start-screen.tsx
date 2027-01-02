'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { ThreadPrimitive } from '@assistant-ui/react';
import {
    BookUser,
    Bot,
    ChevronDown,
    ChevronRight,
    FileText,
    Inbox,
    LifeBuoy,
    Megaphone,
    MessageCircleQuestionMark,
    Moon,
    Puzzle,
    type LucideIcon,
} from 'lucide-react';
import { useColleagueQuestions } from '@/components/colleague-questions/store';
import {
    useDisplayPrefs,
    useFormatDateTime,
} from '@/components/display-preferences';
import { OraLogo } from '@/components/ora/ora-icon';
import { Button } from '@/components/ui/button';
import { useStoredChoice } from '@/hooks/use-stored-flag';
import { useNumbers, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import {
    threadTitle,
    type AssistantThread,
    type SuggestionKey,
} from '@/lib/assistant';
import { toolTitle } from '@/lib/assistant-facts';
import { groupThreads } from '@/lib/assistant-threads';
import { itemKey } from '@/lib/routines';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { ThreadIcon, ThreadWhen } from './chat-list';

type Start = Schemas['AssistantStart'];
type Item = Schemas['AssistantStartItem'];

const ICONS: Record<SuggestionKey, LucideIcon> = {
    unread: Inbox,
    contacts: BookUser,
    templates: FileText,
    campaigns: Megaphone,
    aiProfiles: Bot,
    supportTickets: LifeBuoy,
    extensions: Puzzle,
};

const KINDS = ['question', 'approval', 'file'] as const;
type Kind = (typeof KINDS)[number];
const kindOf = (x: Item): Kind | undefined => KINDS.find((k) => k === x.kind);

const NOTHING: Start = { items: [] };

/** What waits for the member and their newest summary, read when it shows. */
export function useStart(shown: boolean): Start | null {
    const [start, setStart] = useState<Start | null>(null);
    const load = useCallback(() => {
        fetch('/bff/assistant-start', { cache: 'no-store' })
            .then((r) => r.json() as Promise<{ data?: Start }>)
            .then(({ data }) => {
                setStart(data && Array.isArray(data.items) ? data : NOTHING);
            })
            .catch(() => setStart(NOTHING)); // the screen is only shorter
    }, []);
    // A colleague's question that arrives or goes changes the list.
    const asked = useColleagueQuestions().list.length;
    useEffect(() => {
        if (shown) load();
    }, [shown, load, asked]);
    return start;
}

/** The figures of a night that stand on the start of a chat. */
const FIGURES = ['ai_replies', 'handovers', 'unanswered', 'waiting'];

/**
 * A chat before its first message: what waits for the member, the night's
 * summary, example questions and, in the side panel, the recent chats.
 */
export function StartScreen({
    name,
    compact,
    start,
    threads,
    suggestions,
    onOpen,
    onQuestions,
}: {
    /** The member's first name. */
    name: string;
    compact: boolean;
    start: Start | null;
    threads: AssistantThread[];
    suggestions: SuggestionKey[];
    onOpen: (thread: string) => void;
    /** Shows the questions of colleagues. */
    onQuestions: () => void;
}) {
    const t = useT();
    const items = (start?.items ?? []).filter((x) => kindOf(x) && x.count > 0);
    // Open until the member asked something, then as they left it.
    const [choice, setChoice] = useStoredChoice(
        'messora:ora-examples',
        ['open', 'closed', 'auto'],
        'auto',
    );
    const open = choice === 'auto' ? threads.length === 0 : choice === 'open';
    return (
        <div
            // Scrolls by itself: the chat around it follows its end, and this
            // is read from its top.
            className="-mx-4 min-h-0 flex-1 overflow-y-auto px-4"
            data-testid="assistant-start"
        >
            <div className="mx-auto flex min-h-full w-full max-w-[54rem] flex-col gap-5 py-2">
                <div className="flex items-center gap-4">
                    <span
                        aria-hidden
                        className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-muted"
                    >
                        <OraLogo className="size-7" />
                    </span>
                    <div className="min-w-0">
                        <h2
                            className={cn(
                                'font-semibold tracking-tight text-balance',
                                compact ? 'text-base' : 'text-xl',
                            )}
                        >
                            {t(
                                compact
                                    ? 'assistant.start.hello'
                                    : 'assistant.welcome.title',
                                { name },
                            )}
                        </h2>
                        <p className="mt-0.5 text-sm text-muted-foreground">
                            {t(
                                compact
                                    ? 'assistant.welcome.short'
                                    : 'assistant.welcome.body',
                            )}
                        </p>
                    </div>
                </div>
                {items.length > 0 && (
                    <Waiting
                        items={items}
                        compact={compact}
                        onOpen={onOpen}
                        onQuestions={onQuestions}
                    />
                )}
                {!compact && start?.summary?.summary && (
                    <Night run={start.summary} />
                )}
                {suggestions.length > 0 && (
                    <Examples
                        keys={suggestions}
                        compact={compact}
                        open={open}
                        onOpenChange={(o) => setChoice(o ? 'open' : 'closed')}
                    />
                )}
                {compact && threads.length > 0 && (
                    <Recent
                        threads={threads}
                        // With the questions open there is room for fewer.
                        count={open && suggestions.length > 0 ? 2 : 4}
                        onOpen={onOpen}
                    />
                )}
            </div>
        </div>
    );
}

const ROW =
    'flex w-full items-center gap-3 px-4 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset';
const BOX = 'overflow-hidden rounded-2xl border bg-card';

function Waiting({
    items,
    compact,
    onOpen,
    onQuestions,
}: {
    items: Item[];
    compact: boolean;
    onOpen: (thread: string) => void;
    onQuestions: () => void;
}) {
    const t = useT();
    const id = useId();
    const { number } = useNumbers();
    const detail = (x: Item) => {
        if (!x.name) return null;
        if (x.kind === 'question')
            return t('assistant.start.asks', { name: x.name });
        if (x.kind === 'approval' && x.tool)
            return t('assistant.start.about', {
                what: toolTitle(t, { type: 'tool', name: x.tool }),
                name: x.name,
            });
        return x.name;
    };
    return (
        <section aria-labelledby={id} data-testid="assistant-start-waiting">
            <h3
                id={id}
                className="mb-2 text-xs font-medium text-muted-foreground"
            >
                {t('assistant.start.waiting')}
            </h3>
            <ul
                className={cn(
                    BOX,
                    'grid divide-y',
                    !compact &&
                        'md:auto-cols-fr md:grid-flow-col md:divide-x md:divide-y-0',
                )}
            >
                {items.map((x) => (
                    <li key={x.kind} className="min-w-0">
                        <button
                            type="button"
                            data-kind={x.kind}
                            onClick={() =>
                                x.thread_id
                                    ? onOpen(x.thread_id)
                                    : onQuestions()
                            }
                            className={cn(ROW, 'min-h-15 py-2')}
                        >
                            <span
                                className={cn(
                                    'font-semibold tabular-nums',
                                    compact ? 'text-base' : 'text-2xl',
                                )}
                            >
                                {number(x.count)}
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium">
                                    {t(
                                        `assistant.start.${kindOf(x) ?? 'file'}`,
                                        { count: x.count },
                                    )}
                                </span>
                                <span className="block truncate text-xs text-muted-foreground">
                                    {detail(x)}
                                </span>
                            </span>
                            <ChevronRight
                                aria-hidden
                                className="size-4 shrink-0 text-muted-foreground"
                            />
                        </button>
                    </li>
                ))}
            </ul>
        </section>
    );
}

function Night({ run }: { run: Schemas['AssistantRoutineRun'] }) {
    const t = useT();
    const id = useId();
    const date = useFormatDateTime();
    const { number } = useNumbers();
    const figures = FIGURES.flatMap((key) => {
        const item = run.summary?.items.find((x) => x.key === key);
        const label = itemKey(key);
        return item && label ? [{ key, count: item.count, label }] : [];
    });
    if (figures.length === 0) return null;
    return (
        <section
            aria-labelledby={id}
            className={cn(BOX, 'p-4')}
            data-testid="assistant-start-night"
        >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Moon aria-hidden className="size-4 text-primary" />
                <h3 id={id} className="text-sm font-medium">
                    {t('assistant.start.night')}
                </h3>
                <span className="text-xs text-muted-foreground">
                    {date(run.finished_at ?? run.due_at)}
                </span>
                <Button asChild variant="outline" size="sm" className="ml-auto">
                    <Link href={`/assistant/routines?run=${run.id}`}>
                        {t('routines.openSummary')}
                    </Link>
                </Button>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-4 md:grid-cols-4">
                {figures.map((f) => (
                    <div
                        key={f.key}
                        className="flex flex-col-reverse justify-end"
                    >
                        <dt className="text-xs text-muted-foreground">
                            {t(f.label)}
                        </dt>
                        <dd className="text-xl font-semibold tabular-nums">
                            {number(f.count)}
                        </dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}

/** The example questions in one box that folds. */
export function Examples({
    keys,
    compact,
    open,
    onOpenChange,
}: {
    keys: SuggestionKey[];
    compact: boolean;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const t = useT();
    const id = useId();
    return (
        <section className={BOX} data-testid="assistant-examples">
            <h3>
                <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={id}
                    onClick={() => onOpenChange(!open)}
                    className={cn(ROW, 'h-11 gap-2')}
                >
                    <MessageCircleQuestionMark
                        aria-hidden
                        className="size-4 text-primary"
                    />
                    <span className="text-sm font-medium">
                        {t('assistant.start.examples')}
                    </span>
                    <span className="text-xs text-muted-foreground">
                        {keys.length}
                    </span>
                    <span className="ml-auto text-xs text-muted-foreground">
                        {t(
                            open
                                ? 'assistant.start.hide'
                                : 'assistant.start.show',
                        )}
                    </span>
                    <ChevronDown
                        aria-hidden
                        className={cn(
                            'size-4 text-muted-foreground transition-transform motion-reduce:transition-none',
                            open && 'rotate-180',
                        )}
                    />
                </button>
            </h3>
            {open && (
                <ul
                    id={id}
                    className={cn(
                        'grid gap-px border-t bg-border',
                        !compact && 'md:grid-cols-2',
                    )}
                >
                    {keys.map((k) => {
                        const Icon = ICONS[k];
                        return (
                            <li key={k} className="bg-card">
                                <ThreadPrimitive.Suggestion
                                    prompt={t(
                                        `assistant.suggestions.${k}.prompt` as MessageKey,
                                    )}
                                    send
                                    data-testid="assistant-suggestion"
                                    className={cn(ROW, 'min-h-11 py-2 text-sm')}
                                >
                                    <Icon
                                        aria-hidden
                                        className="size-4 shrink-0 text-muted-foreground"
                                    />
                                    {t(
                                        `assistant.suggestions.${k}.title` as MessageKey,
                                    )}
                                </ThreadPrimitive.Suggestion>
                            </li>
                        );
                    })}
                    {/* The last cell of an odd number stays blank. */}
                    {!compact && keys.length % 2 === 1 && (
                        <li aria-hidden className="hidden bg-card md:block" />
                    )}
                </ul>
            )}
        </section>
    );
}

function Recent({
    threads,
    count,
    onOpen,
}: {
    threads: AssistantThread[];
    count: number;
    onOpen: (thread: string) => void;
}) {
    const t = useT();
    const id = useId();
    const prefs = useDisplayPrefs();
    const recent = groupThreads(threads, prefs)
        .flatMap((g) => g.threads)
        .slice(0, count);
    return (
        <section aria-labelledby={id} data-testid="assistant-start-recent">
            <h3
                id={id}
                className="mb-2 text-xs font-medium text-muted-foreground"
            >
                {t('assistant.start.recent')}
            </h3>
            <ul className={cn(BOX, 'divide-y')}>
                {recent.map((th) => (
                    <li key={th.id}>
                        <button
                            type="button"
                            onClick={() => onOpen(th.id)}
                            className={cn(ROW, 'h-11')}
                        >
                            <ThreadIcon thread={th} className="size-6" />
                            <span
                                className={cn(
                                    'min-w-0 flex-1 truncate text-sm',
                                    th.waiting && 'font-medium',
                                )}
                            >
                                {threadTitle(th, t('assistant.untitled'))}
                            </span>
                            <ThreadWhen thread={th} />
                            <ChevronRight
                                aria-hidden
                                className="size-4 shrink-0 text-muted-foreground"
                            />
                        </button>
                    </li>
                ))}
            </ul>
        </section>
    );
}
