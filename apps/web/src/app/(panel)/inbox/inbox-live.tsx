'use client';

import {
    createContext,
    useContext,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import {
    RESYNCED,
    useDebouncedRefresh,
    useRealtimeChannel,
    useRealtimeEvents,
} from '@/components/realtime';
import { useT } from '@/i18n/client';
import {
    InboxStore,
    type InboxApi,
    type InboxOptions,
    type InboxPage,
    type InboxState,
    type Part,
    type RowsPage,
    type ThreadPatch,
} from '@/lib/inbox-live';
import { retryDelay } from '@/lib/rate-limit';
import { isInboxChannel } from '@/lib/realtime-sync';
import type { Schemas } from '@/lib/types';
import { useInboxDepartments } from './departments-context';

/** A refusal of the panel's own routes, in the user's language. */
class InboxError extends Error {
    readonly status: number;
    /** Seconds to wait after a 429 (lib/rate-limit.ts). */
    readonly retryAfter: number;
    constructor(res: Response, message: string) {
        super(message);
        this.status = res.status;
        this.retryAfter = Number(res.headers.get('retry-after'));
    }
}

export async function call<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`/bff/inbox/${path}`, init);
    const out = (await res.json().catch(() => null)) as {
        ok: boolean;
        data?: T;
        message?: string;
    } | null;
    if (!res.ok || !out?.ok) throw new InboxError(res, out?.message ?? '');
    return out.data as T;
}
export const post = <T,>(path: string, body: unknown = {}) =>
    call<T>(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });

/** How many unread conversations match the list's filters now. */
export const countUnread = (query: string) =>
    post<{ count: number; as_of: string }>('read', { query, dryRun: true });

export type NoReplyResult = Schemas['MarkNoReplyNeededResult'];

/** "No reply needed" for chosen conversations or every waiting one of the
 * list's filters; `dryRun` only counts them. */
export const markNoReply = (
    choice: { ids: string[] } | { query: string },
    more: { dryRun?: boolean; asOf?: string; handedOver?: boolean },
) => post<NoReplyResult>('no-reply', { ...choice, ...more });

export const undoNoReply = (batch: string) =>
    post<Schemas['UndoNoReplyNeededResult']>('no-reply', { undo: batch });

const inboxApi: InboxApi = {
    rows: (query, { ids, cursor }, signal) =>
        call<RowsPage>(
            `conversations?${new URLSearchParams({
                query,
                ...(ids && { ids: ids.join(',') }),
                ...(cursor && { cursor }),
            })}`,
            { signal },
        ),
    thread: (id, parts, known, signal) =>
        call<ThreadPatch | null>(
            `conversations/${id}?${new URLSearchParams({
                parts: parts.join(','),
                ...known,
            })}`,
            { signal },
        ),
    read: (id) => post(`conversations/${id}/read`),
    readMany: (choice) =>
        post<{ count: number }>(
            'read',
            'ids' in choice
                ? { ids: choice.ids }
                : { query: choice.query, asOf: choice.asOf },
        ).then((r) => r.count),
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The API takes this many chosen conversations at once. */
export const MAX_CHOSEN = 500;

type Ctx = {
    store: InboxStore;
    /** Shows a conversation, or only the list, without reading the page
     * again; the address follows. */
    select: (id?: string, replace?: boolean) => void;
    /** Conversations being chosen for a bulk action; null = not choosing. */
    chosen: ReadonlySet<string> | null;
    setChosen: (ids: ReadonlySet<string> | null) => void;
    /** Chooses a conversation, or not any more. */
    toggle: (id: string) => void;
};

const Context = createContext<Ctx | null>(null);

export function useInbox(): Ctx {
    const c = useContext(Context);
    if (!c) throw new Error('useInbox outside InboxLive');
    return c;
}

export function useInboxState(): InboxState {
    const { store } = useInbox();
    return useSyncExternalStore(
        store.subscribe,
        store.getState,
        store.getState,
    );
}

/** What the address says now. The router's own parameters follow a moment
 * later, after a transition. */
function inAddress(): string | undefined {
    const id = new URLSearchParams(window.location.search).get('c');
    return id && UUID.test(id) ? id : undefined;
}

/** A plain click, not one that opens a tab or a window. */
export const plainClick = (e: React.MouseEvent) =>
    e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

/** Pages already shown: Back brings the same one again, as old as it is. */
const shownPages = new Set<number>();

/**
 * Holds the inbox (lib/inbox-live.ts): the server renders the first page,
 * from then on the browser reads only what changed.
 */
export function InboxLive({
    page,
    refused,
    can,
    skip,
    children,
}: {
    page: InboxPage;
    /** What stands around the list and the conversation is incomplete: the
     * request limit refused a read while the server rendered. */
    refused: boolean;
    can: InboxOptions['can'];
    skip: Part[];
    children: React.ReactNode;
}) {
    const t = useT();
    const router = useRouter();
    const params = useSearchParams();
    const departments = useInboxDepartments();
    const [store] = useState(
        () =>
            new InboxStore(page, {
                api: inboxApi,
                can,
                skip,
                hidden: () => document.visibilityState === 'hidden',
            }),
    );
    useLayoutEffect(() => {
        store.connect({
            departments: departments?.me ?? null,
            onReadFailed: (err) => {
                // The session ended: the page leads to the sign-in.
                if (err instanceof InboxError && err.status === 401)
                    return router.refresh();
                toast.error(t('inbox.bulk.failedOne'));
            },
        });
    }, [store, departments, router, t]);
    const [chosen, setChosen] = useState<ReadonlySet<string> | null>(null);

    // Before the paint: other filters never show the old list.
    const first = useRef(page);
    useLayoutEffect(() => {
        if (first.current !== page) store.fromServer(page, inAddress());
        first.current = page;
        if (shownPages.has(page.now)) {
            store.reload();
            store.refresh(['conversation', 'messages']);
        }
        shownPages.add(page.now);
    }, [page, store]);

    // Rare, and the only part that needs the whole page again: later than
    // the store's own reads, which come first.
    useEffect(() => {
        if (!refused) return;
        const timer = setTimeout(
            () => router.refresh(),
            retryDelay({ status: 429, retryAfter: 10 }),
        );
        return () => clearTimeout(timer);
    }, [page, refused, router]);

    // Back, forward and links to a conversation of the same list.
    useLayoutEffect(() => {
        store.open(inAddress());
    }, [params, store]);

    useEffect(() => {
        store.start();
        const onVisible = () => {
            if (document.visibilityState !== 'hidden') store.wake();
        };
        document.addEventListener('visibilitychange', onVisible);
        const timer = setInterval(() => store.tick(), 60_000);
        return () => {
            document.removeEventListener('visibilitychange', onVisible);
            clearInterval(timer);
            store.stop();
        };
    }, [store]);

    const [ctx] = useState(() => ({
        store,
        select: (id?: string, replace = false) => {
            const q = new URLSearchParams(window.location.search);
            q.delete('m');
            if (id) q.set('c', id);
            else q.delete('c');
            const href = q.size ? `/inbox?${q}` : '/inbox';
            if (id !== inAddress())
                window.history[replace ? 'replaceState' : 'pushState'](
                    null,
                    '',
                    href,
                );
            // At once, not when the router has followed the address.
            store.open(id, store.getState().status === 'failed');
        },
        setChosen,
        toggle: (id: string) =>
            setChosen((now) => {
                const next = new Set(now);
                if (!next.delete(id) && next.size < MAX_CHOSEN) next.add(id);
                return next;
            }),
    }));
    return (
        <Context.Provider value={{ ...ctx, chosen }}>
            <Events />
            {children}
        </Context.Provider>
    );
}

/** One department's channel while the inbox is open. */
function DepartmentChannel({ id }: { id: string }) {
    useRealtimeChannel(`inbox:department:${id}`);
    return null;
}

/**
 * Hands the realtime events to the store. The open conversation's own
 * channel is followed too: its AI state, handoffs and timeline are
 * announced there, and campaign messages announce their ticks only there,
 * so a campaign's read receipts never reach the inbox channels.
 */
function Events() {
    const { store } = useInbox();
    const { selected, status } = useInboxState();
    // After a gap nothing is sure: the page is read again.
    const refresh = useDebouncedRefresh(500, 2500);
    const own =
        selected && status === 'ready' ? `conversation:${selected}` : undefined;
    useRealtimeChannel(own);
    useRealtimeEvents((channel, e) => {
        if (!isInboxChannel(channel) && channel !== own) return;
        if (e.type === RESYNCED) refresh();
        else store.event(e);
    });
    // Departments mode: members follow their departments' channels
    // (read_all already has inbox:all).
    const departments = useInboxDepartments();
    if (!departments || departments.me.readAll) return null;
    return departments.me.departments.map((id) => (
        <DepartmentChannel key={id} id={id} />
    ));
}
