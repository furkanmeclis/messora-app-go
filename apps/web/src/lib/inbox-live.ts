/**
 * The inbox in the browser: the conversations of the list, the open
 * conversation, and how both follow the realtime events. An event reads only
 * what it concerns again: the rows it names (all rows of a moment in one
 * request; the server decides whether they still match the filters and who
 * may see them) and the parts of the open conversation it changed.
 *
 * Free of React and of the network (InboxApi), so it can be unit-tested; the
 * panel's provider is app/(panel)/inbox/inbox-live.tsx.
 */
import type {
    AIDraft,
    Contact,
    Conversation,
    ConversationActivity,
    ConversationAutomationRun,
    ConversationEvent,
    ConversationHandoff,
    ConversationNote,
    InboxMessage,
    Note,
    QuickReply,
    Schemas,
    Template,
} from './types';
import {
    shouldDropRow,
    type DropEvent,
    type DropMe,
} from './inbox-departments.ts';

/** Conversations a page of the list has. */
export const PAGE = 50;

export type ThreadData = {
    conversation: Conversation;
    messages: InboxMessage[];
    nextCursor?: string;
    /** Who was given the conversation when, closed and opened. */
    events: ConversationEvent[];
    templates: Template[];
    /** The team's quick replies (the composer's "/" picker). */
    quickReplies: QuickReply[];
    contact?: Contact;
    notes: Note[];
    /** Internal notes of the conversation (never sent to the customer). */
    convNotes: ConversationNote[];
    /** The pending escalation, when one waits for a person. */
    pendingHandoff?: ConversationHandoff;
    drafts: AIDraft[];
    /** What the AI's answers and drafts rest on (the knowledge base). */
    aiSources: Schemas['AIAnswerSource'][];
    canOpenSources: boolean;
    /** null until its tab was opened. */
    activity: ConversationActivity[] | null;
    activityCursor?: string;
    runs: ConversationAutomationRun[] | null;
    /** null without the tickets extension or the right to see them. */
    tickets: Schemas['Ticket'][] | null;
    canManageTickets: boolean;
    /** null without a connected store or the right to see orders. */
    orders: Schemas['StoreOrder'][] | null;
    /** null while SLA is not active. */
    sla: Schemas['SLAStatus'] | null;
};

/** What can be read again of a conversation, each on its own. */
export const PARTS = [
    'conversation',
    'messages',
    'events',
    'convNotes',
    'drafts',
    'handoff',
    'aiSources',
    'activity',
    'runs',
    'tickets',
    'orders',
    'sla',
    'contact',
    'notes',
    'templates',
    'quickReplies',
] as const;
export type Part = (typeof PARTS)[number];

/** What must be there to show a conversation. */
export const CORE: Part[] = ['conversation', 'messages'];
/** What the conversation shows around it, read once it is on the screen. */
export const DETAILS: Part[] = [
    'events',
    'convNotes',
    'drafts',
    'tickets',
    'orders',
    'sla',
    'contact',
    'notes',
];
const SLA: Part[] = ['sla'];
/** The same for every conversation of a number: read now and then. */
const SHARED: Part[] = ['templates', 'quickReplies'];
const SHARED_MS = 5 * 60_000;

export type ThreadPatch = Partial<ThreadData>;
export type RowsPage = { items: Conversation[]; more: boolean };
export type ReadChoice =
    { ids: string[] } | { query: string; asOf: string; count: number };

/** The reads and writes of the inbox (BFF routes in the panel). */
export type InboxApi = {
    /** Rows matching the filters: a page, or only those of ids. */
    rows(
        query: string,
        of: { ids?: string[]; cursor?: string },
        signal: AbortSignal,
    ): Promise<RowsPage>;
    /** Parts of a conversation; null when it is not visible (any more). */
    thread(
        id: string,
        parts: Part[],
        known: { account?: string; contact?: string },
        signal: AbortSignal,
    ): Promise<ThreadPatch | null>;
    read(id: string): Promise<void>;
    readMany(choice: ReadChoice): Promise<number>;
};

/** What the server rendered. */
export type InboxPage = {
    /** The filters, as the address has them. */
    query: string;
    rows: Conversation[];
    more: boolean;
    selected?: string;
    thread: ThreadData | null;
    now: number;
};

export type InboxState = {
    query: string;
    rows: Conversation[];
    more: boolean;
    loadingMore: boolean;
    selected?: string;
    thread: ThreadData | null;
    status: 'none' | 'loading' | 'ready' | 'missing' | 'failed';
    now: number;
};

export type LiveEvent = {
    type: string;
    synced?: boolean;
    conversation_id?: unknown;
    [key: string]: unknown;
};

// ── Rows ───────────────────────────────────────────────────────────────────

/** Compares two RFC 3339 times; the API's have microseconds, Date has not. */
export function compareTime(a: string, b: string): number {
    const d = Date.parse(a) - Date.parse(b);
    if (d) return d;
    const frac = (s: string) =>
        (/\.(\d+)/.exec(s)?.[1] ?? '').padEnd(9, '0').slice(0, 9);
    const x = frac(a);
    const y = frac(b);
    return x < y ? -1 : x > y ? 1 : 0;
}

/** Whether the list shows who waits, the longest wait first. */
export const isWaitingList = (query: string) =>
    new URLSearchParams(query).get('waiting') === '1';

/** The API's order of a list. */
export function rowOrder(waiting: boolean) {
    return (a: Conversation, b: Conversation) => {
        const byId = a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
        if (!waiting)
            return compareTime(b.last_message_at, a.last_message_at) || -byId;
        return (
            compareTime(a.waiting_since ?? '9999', b.waiting_since ?? '9999') ||
            byId
        );
    };
}

/**
 * The list after the server was asked about some conversations: those it
 * returned take their place, those it did not no longer belong here. What
 * would come after the last loaded row waits for its page (more).
 */
export function mergeRows(
    rows: Conversation[],
    more: boolean,
    asked: Iterable<string>,
    found: Conversation[],
    waiting: boolean,
): Conversation[] {
    const gone = new Set(asked);
    const order = rowOrder(waiting);
    const last = rows.at(-1);
    const fits = (c: Conversation) => !more || !last || order(c, last) <= 0;
    return [
        ...rows.filter((r) => !gone.has(r.id)),
        ...found.filter((c) => gone.has(c.id) && fits(c)),
    ].sort(order);
}

/**
 * The list after its first page was read again: further pages stay under it.
 * A row the page no longer has although it would be in it is gone.
 */
export function mergeFirstPage(
    rows: Conversation[],
    more: boolean,
    page: RowsPage,
    waiting: boolean,
): RowsPage {
    const last = page.items.at(-1);
    if (!page.more || !last) return page;
    const order = rowOrder(waiting);
    const fresh = new Set(page.items.map((c) => c.id));
    const under = rows.filter((r) => !fresh.has(r.id) && order(last, r) < 0);
    return {
        items: [...page.items, ...under],
        more: under.length > 0 ? more : true,
    };
}

/**
 * Whether a conversation.updated tells nothing the row does not say. Only
 * for snapshots (synced): they repeat what the page was just rendered with.
 */
export function saysNothingNew(c: Conversation, e: LiveEvent): boolean {
    return (
        e.type === 'conversation.updated' &&
        c.unread_count === e.unread_count &&
        c.status === e.status &&
        (c.assignee?.id ?? null) === (e.assignee_id ?? null) &&
        c.owner_type === e.owner_type &&
        c.ai_mode === e.ai_mode &&
        c.ai_status === e.ai_status &&
        !!c.pending_handoff_id === !!e.pending_handoff &&
        (c.department === undefined ||
            ((c.department?.id ?? null) === (e.department_id ?? null) &&
                c.routing_state === e.routing_state)) &&
        typeof e.last_message_at === 'string' &&
        compareTime(c.last_message_at, e.last_message_at) === 0
    );
}

// ── The open conversation ──────────────────────────────────────────────────

/** What of the open conversation an event about it changes. */
export function partsFor(e: LiveEvent, d: ThreadData): Part[] {
    const live: Part[] = [];
    if (d.sla) live.push('sla');
    const c = d.conversation;
    switch (e.type) {
        case 'conversation.updated':
            if (
                (c.assignee?.id ?? null) !== (e.assignee_id ?? null) ||
                c.status !== e.status
            )
                live.push('events');
            if (!!c.pending_handoff_id !== !!e.pending_handoff)
                live.push('handoff', 'drafts');
            return ['conversation', ...live];
        case 'message.created':
            // A sent message replaces the AI's drafts.
            if (d.drafts.length > 0) live.push('drafts');
            return ['messages', ...live];
        case 'message.status':
        case 'message.updated':
            return ['messages'];
        case 'conversation.handoff':
            return ['conversation', 'handoff', 'drafts', 'events'];
        case 'ai.status':
            return ['conversation', 'drafts'];
        case 'automation.run.updated':
            return d.runs ? ['runs'] : [];
        case 'conversation.activity': {
            const kind = typeof e.kind === 'string' ? e.kind : '';
            const of: Part[] = d.activity ? ['activity'] : [];
            if (kind === 'note_added') return [...of, 'convNotes'];
            if (kind.startsWith('ai_draft')) return [...of, 'drafts'];
            if (kind.startsWith('message_') || kind.startsWith('automation_'))
                return of;
            return [...of, 'conversation'];
        }
        default:
            return [];
    }
}

/** The newest page of messages over what was loaded: messages that left the
 * page because newer ones came stay. */
export function mergeMessages(
    old: { messages: InboxMessage[]; nextCursor?: string },
    page: { messages: InboxMessage[]; nextCursor?: string },
): { messages: InboxMessage[]; nextCursor?: string } {
    const last = page.messages.at(-1);
    const at = last ? old.messages.findIndex((m) => m.id === last.id) : -1;
    const under = at < 0 ? [] : old.messages.slice(at + 1);
    return under.length > 0
        ? { messages: [...page.messages, ...under], nextCursor: old.nextCursor }
        : page;
}

const EMPTY: Omit<
    ThreadData,
    'conversation' | 'messages' | 'canOpenSources' | 'canManageTickets'
> = {
    events: [],
    templates: [],
    quickReplies: [],
    notes: [],
    convNotes: [],
    drafts: [],
    aiSources: [],
    activity: null,
    runs: null,
    tickets: null,
    orders: null,
    sla: null,
};

// ── Batches ────────────────────────────────────────────────────────────────

/**
 * Gathers keys for a moment and hands them over together, one batch at a
 * time and, in a steady stream, at most one per `every` ms.
 */
export class Batch<K> {
    private readonly keys = new Set<K>();
    private timer: ReturnType<typeof setTimeout> | undefined;
    private running = false;
    private earliest = 0;
    private urgent = false;
    private readonly run: (keys: K[]) => Promise<void>;
    private readonly ms: number;
    private readonly every: number;
    /** While true, keys only gather. */
    private readonly paused: () => boolean;

    constructor(
        run: (keys: K[]) => Promise<void>,
        ms: number,
        every: number,
        paused: () => boolean = () => false,
    ) {
        this.run = run;
        this.ms = ms;
        this.every = every;
        this.paused = paused;
    }

    add(keys: Iterable<K>, ms = this.ms): void {
        for (const k of keys) this.keys.add(k);
        // Whoever asks for no waiting (their own action) gets it.
        if (ms === 0) {
            this.urgent = true;
            this.stop();
        }
        this.wake(ms);
    }

    /** Goes on after a pause. */
    wake(ms = this.ms): void {
        if (this.keys.size === 0 || this.running || this.paused()) return;
        this.timer ??= setTimeout(
            () => void this.flush(),
            this.urgent ? 0 : Math.max(ms, this.earliest - Date.now()),
        );
    }

    /** Forgets what was gathered; the next batch is a first one. */
    clear(): void {
        this.keys.clear();
        this.earliest = 0;
        this.urgent = false;
        this.stop();
    }

    stop(): void {
        clearTimeout(this.timer);
        this.timer = undefined;
    }

    private async flush(): Promise<void> {
        this.timer = undefined;
        if (this.paused()) return;
        const keys = [...this.keys];
        this.keys.clear();
        this.running = true;
        this.urgent = false;
        this.earliest = Date.now() + this.every;
        try {
            await this.run(keys);
        } catch {
            // Tried again, not at once: the server may be busy.
            for (const k of keys) this.keys.add(k);
            this.earliest = Date.now() + 5000;
        }
        this.running = false;
        this.wake();
    }
}

// ── The store ──────────────────────────────────────────────────────────────

/** A conversation shown as read before the server says so. */
type ReadMark = { at: string; settled?: number };
/** How long a settled mark outlives answers that were already under way. */
const MARK_MS = 10_000;

export type InboxOptions = {
    api: InboxApi;
    can: Pick<ThreadData, 'canOpenSources' | 'canManageTickets'>;
    /** What this member may not read is never asked for. */
    skip?: readonly Part[];
    hidden?: () => boolean;
};

/** What the page around the store knows, and may change. */
export type InboxHost = {
    /** Departments mode, null outside it. */
    departments?: DropMe | null;
    /** Marking as read failed (the count is back). */
    onReadFailed?: (err: unknown) => void;
};

export class InboxStore {
    private state: InboxState;
    /** The rows as the server has them; the state's have the read marks. */
    private rows: Conversation[];
    private thread: ThreadData | null;
    private readonly o: InboxOptions;
    private host: InboxHost = {};
    private readonly listeners = new Set<() => void>();
    private readonly marks = new Map<string, ReadMark>();
    /** The last message each conversation was marked read at. */
    private readonly tried = new Map<string, string>();
    private readonly shared = new Map<
        string,
        { at: number; patch: ThreadPatch }
    >();
    private rowsAbort = new AbortController();
    private threadAbort = new AbortController();
    private readonly dirty: Batch<string>;
    private readonly parts: Batch<Part>;
    private pages = 1;
    /** When rows and the open conversation were last read live. */
    private rowsRead = 0;
    private threadRead = 0;
    private readonly maskedRows = new WeakMap<Conversation, Conversation>();

    constructor(page: InboxPage, o: InboxOptions) {
        this.o = o;
        this.rows = page.rows;
        this.thread = page.thread;
        this.state = {
            query: page.query,
            rows: page.rows,
            more: page.more,
            loadingMore: false,
            selected: page.selected,
            thread: page.thread,
            status: !page.selected ? 'none' : page.thread ? 'ready' : 'missing',
            now: page.now,
        };
        const hidden = o.hidden ?? (() => false);
        this.dirty = new Batch((ids) => this.readRows(ids), 250, 1000, hidden);
        this.parts = new Batch((p) => this.readParts(p), 150, 1000, hidden);
        this.keepShared();
    }

    subscribe = (fn: () => void) => {
        this.listeners.add(fn);
        return () => void this.listeners.delete(fn);
    };
    getState = () => this.state;

    connect(host: InboxHost): void {
        this.host = host;
    }

    /** The page is there (again, in React's strict mode). */
    start(): void {
        this.autoRead();
        this.wake();
    }

    stop(): void {
        this.rowsAbort.abort();
        this.threadAbort.abort();
        this.rowsAbort = new AbortController();
        this.threadAbort = new AbortController();
        this.dirty.stop();
        this.parts.stop();
    }

    /** The tab is visible again: what changed meanwhile is read. */
    wake(): void {
        this.dirty.wake();
        this.parts.wake();
    }

    /** Every minute: how long people wait, and what no event tells (a
     * window that closed, somebody who now waits too long). */
    tick(): void {
        this.set({ now: Date.now() });
        this.reload();
        this.refresh(['conversation', ...(this.thread?.sla ? SLA : [])]);
    }

    /**
     * A page the server rendered: other filters, another conversation, or
     * the same ones again. selected is what the address says now: a page
     * rendered for an earlier address does not bring its conversation back.
     */
    fromServer(page: InboxPage, selected: string | undefined): void {
        if (page.query !== this.state.query) {
            this.resetRows();
            this.pages = 1;
            this.rows = page.rows;
            this.set({ query: page.query, more: page.more, now: page.now });
        } else {
            this.firstPage({ items: page.rows, more: page.more });
            // It may have been rendered before what arrived meanwhile.
            if (Date.now() - this.rowsRead < 5000) this.reload();
        }
        if (page.selected !== selected) return this.open(selected);
        if (selected !== this.state.selected || !this.thread || !page.thread) {
            this.leaveThread();
            this.thread = page.thread;
            this.set({
                selected,
                status: !selected ? 'none' : page.thread ? 'ready' : 'missing',
            });
        } else {
            const { activity, runs } = this.thread;
            this.thread = {
                ...page.thread,
                ...mergeMessages(this.thread, page.thread),
                activity,
                activityCursor: this.thread.activityCursor,
                runs,
            };
            if (activity) this.refresh(['activity', 'runs']);
            if (Date.now() - this.threadRead < 5000) this.refresh(CORE);
            this.set({});
        }
        this.keepShared();
        this.autoRead();
    }

    /** Shows a conversation (none: closes it). The newest click wins: what
     * an earlier one still loads is dropped. */
    open(id: string | undefined, again = false): void {
        if (id === this.state.selected && !again) return;
        this.leaveThread();
        this.thread = null;
        this.set({ selected: id, status: id ? 'loading' : 'none' });
        if (!id) return;
        this.tried.delete(id);
        void this.load(id);
    }

    private leaveThread(): void {
        this.threadAbort.abort();
        this.threadAbort = new AbortController();
        this.parts.clear();
    }

    private async load(id: string): Promise<void> {
        const { signal } = this.threadAbort;
        let patch: ThreadPatch | null;
        try {
            patch = await this.o.api.thread(id, CORE, {}, signal);
        } catch {
            if (!signal.aborted) this.set({ status: 'failed' });
            return;
        }
        if (signal.aborted) return;
        if (!patch?.conversation || !patch.messages) {
            this.set({ status: 'missing' });
            return;
        }
        const shared = this.sharedOf(patch.conversation);
        this.thread = {
            ...EMPTY,
            canOpenSources: this.o.can.canOpenSources,
            canManageTickets: this.o.can.canManageTickets,
            conversation: patch.conversation,
            messages: patch.messages,
            nextCursor: patch.nextCursor,
            ...shared,
        };
        this.set({ status: 'ready' });
        this.autoRead();
        const c = patch.conversation;
        this.refresh([
            ...DETAILS,
            ...(c.pending_handoff_id ? (['handoff'] as const) : []),
            ...(shared ? [] : SHARED),
            ...this.missingSources(),
        ]);
    }

    /** AI answers whose sources were not read yet. */
    private missingSources(): Part[] {
        const d = this.thread;
        const known = new Set(d?.aiSources.map((s) => s.ai_usage_id));
        const has = (usage?: string | null) => !!usage && !known.has(usage);
        return d?.messages.some((m) => has(m.ai_usage_id)) ||
            d?.drafts.some((x) => has(x.ai_usage_id))
            ? ['aiSources']
            : [];
    }

    /** Reads parts of the open conversation again; at once after the
     * member's own change. */
    refresh(parts: Part[], now = false): void {
        if (!this.state.selected || !this.thread) return;
        this.parts.add(
            parts.filter((p) => !this.o.skip?.includes(p)),
            now ? 0 : undefined,
        );
    }

    /** The member changed a conversation: its row and these parts. */
    changed(id: string, parts: Part[] = ['conversation', 'events']): void {
        this.dirty.add([id], 0);
        if (id === this.state.selected) this.refresh(parts, true);
    }

    private async readParts(parts: Part[]): Promise<void> {
        const id = this.state.selected;
        const { signal } = this.threadAbort;
        const c = this.thread?.conversation;
        if (!id || !c || parts.length === 0) return;
        let patch: ThreadPatch | null;
        try {
            patch = await this.o.api.thread(
                id,
                parts,
                { account: c.phone_number.account_id, contact: c.contact.id },
                signal,
            );
        } catch (err) {
            if (signal.aborted) return;
            throw err;
        }
        if (signal.aborted || !this.thread) return;
        if (!patch) {
            // It left the member's sight.
            this.leaveThread();
            this.thread = null;
            this.set({ status: 'missing' });
            return;
        }
        const old = this.thread;
        this.threadRead = Date.now();
        this.thread = {
            ...old,
            ...patch,
            ...(patch.messages &&
                mergeMessages(old, {
                    messages: patch.messages,
                    nextCursor: patch.nextCursor,
                })),
        };
        if (!patch.messages) this.thread.nextCursor = old.nextCursor;
        // Settled escalations have no handoff to show.
        if (!this.thread.conversation.pending_handoff_id)
            this.thread.pendingHandoff = undefined;
        this.keepShared(parts);
        this.set({});
        this.autoRead();
        if (!parts.includes('aiSources')) this.refresh(this.missingSources());
    }

    private sharedOf(c: Conversation): ThreadPatch | undefined {
        const s = this.shared.get(c.phone_number.account_id);
        return s && Date.now() - s.at < SHARED_MS ? s.patch : undefined;
    }

    /** Keeps the templates and quick replies for the next conversation. */
    private keepShared(parts: Part[] = SHARED): void {
        const d = this.thread;
        if (!d || !SHARED.some((p) => parts.includes(p))) return;
        this.shared.set(d.conversation.phone_number.account_id, {
            at: Date.now(),
            patch: { templates: d.templates, quickReplies: d.quickReplies },
        });
    }

    // ── Events ─────────────────────────────────────────────────────────────

    /** An event of an inbox channel or of the open conversation's own. */
    event(e: LiveEvent): void {
        const id =
            typeof e.conversation_id === 'string' ? e.conversation_id : '';
        if (e.type === 'conversation.updated' && !id) {
            // Many changed at once (marked read in bulk).
            this.reload();
            this.refresh(['conversation']);
            return;
        }
        if (!id) return;
        const me = this.host.departments;
        if (me && e.type === 'conversation.updated') {
            // A row that left the member's scope goes at once.
            if (shouldDropRow({ id }, e as unknown as DropEvent, me)) {
                this.rows = this.rows.filter((r) => r.id !== id);
                this.set({});
            }
        }
        if (e.type === 'conversation.updated' || e.type === 'message.created') {
            const row = this.state.rows.find((r) => r.id === id);
            // What a re-sync says about a message, it says about its
            // conversation, too.
            const known =
                e.synced &&
                !!row &&
                (e.type === 'message.created' || saysNothingNew(row, e));
            if (!known) this.dirty.add([id]);
        }
        const d = this.state.thread;
        if (id !== this.state.selected || !d) return;
        // A snapshot of a message the thread already shows like that.
        if (
            e.synced &&
            d.messages.some(
                (m) => m.id === e.message_id && m.status === e.status,
            )
        )
            return;
        // The ticks of our last message are in the list, too.
        if (
            e.type === 'message.status' &&
            d.conversation.last_message?.direction === 'outbound'
        )
            this.dirty.add([id]);
        if (e.synced && saysNothingNew(d.conversation, e)) return;
        this.refresh(partsFor(e, d));
    }

    // ── The list ───────────────────────────────────────────────────────────

    /** Reads the first page again (with what else changed). */
    reload(): void {
        this.dirty.add(['*']);
    }

    private async readRows(ids: string[]): Promise<void> {
        const { signal } = this.rowsAbort;
        const { query } = this.state;
        const all = ids.includes('*') || ids.length > PAGE;
        let page: RowsPage;
        try {
            page = await this.o.api.rows(query, all ? {} : { ids }, signal);
        } catch (err) {
            if (signal.aborted) return;
            throw err;
        }
        if (signal.aborted) return;
        this.rowsRead = Date.now();
        if (all) {
            this.firstPage(page);
            return this.readFurther(new Set(page.items.map((c) => c.id)));
        }
        this.put(ids, page.items);
        // New customers push the list down: what is far below the pages the
        // member asked for is read again when they scroll there.
        const keep = PAGE * (this.pages + 1);
        const cut = this.rows.length > keep;
        if (cut) this.rows = this.rows.slice(0, PAGE * this.pages);
        this.set({ more: this.state.more || cut });
        if (this.rows.length === 0 && this.state.more) this.reload();
    }

    /** The rows under the first page, after everything may have changed. */
    private async readFurther(first: Set<string>): Promise<void> {
        const { signal } = this.rowsAbort;
        const under = this.rows.map((c) => c.id).filter((id) => !first.has(id));
        for (let i = 0; i < under.length; i += PAGE) {
            const ids = under.slice(i, i + PAGE);
            const page = await this.o.api
                .rows(this.state.query, { ids }, signal)
                .catch(() => null);
            if (!page || signal.aborted) return;
            this.put(ids, page.items);
            this.set({});
        }
    }

    private put(asked: string[], found: Conversation[]): void {
        const { query, more } = this.state;
        const waiting = isWaitingList(query);
        this.rows = mergeRows(this.rows, more, asked, found, waiting);
    }

    private firstPage(page: RowsPage): void {
        const { query, more } = this.state;
        const waiting = isWaitingList(query);
        const r = mergeFirstPage(this.rows, more, page, waiting);
        this.rows = r.items;
        this.set({ more: r.more });
    }

    private resetRows(): void {
        this.rowsAbort.abort();
        this.rowsAbort = new AbortController();
        this.dirty.clear();
        this.set({ loadingMore: false });
    }

    /** The next page, under the last row there is. */
    async loadMore(): Promise<void> {
        const cursor = this.rows.at(-1)?.id;
        if (!this.state.more || this.state.loadingMore || !cursor) return;
        const { signal } = this.rowsAbort;
        this.set({ loadingMore: true });
        try {
            const page = await this.o.api.rows(
                this.state.query,
                { cursor },
                signal,
            );
            if (signal.aborted) return;
            this.pages++;
            const fresh = page.items.map((c) => c.id);
            this.rows = mergeRows(
                this.rows,
                false,
                fresh,
                page.items,
                isWaitingList(this.state.query),
            );
            this.set({ more: page.more, loadingMore: false });
        } catch (err) {
            if (signal.aborted) return;
            this.set({ loadingMore: false });
            throw err;
        }
    }

    // ── Reading ────────────────────────────────────────────────────────────

    /** The open conversation is read: at once here, then on the server. */
    private autoRead(): void {
        const c = this.thread?.conversation;
        if (!c || c.unread_count === 0) return;
        if (this.tried.get(c.id) === c.last_message_at) return;
        this.tried.set(c.id, c.last_message_at);
        // Who only looks on after a transfer reads their own notifications,
        // not the team's count.
        const mark =
            c.access === 'read_only' ? undefined : this.mark([c]).get(c.id);
        this.set({});
        this.o.api.read(c.id).then(
            () => {
                if (mark) this.settle([mark]);
            },
            (err: unknown) => {
                if (mark && this.marks.get(c.id) === mark)
                    this.marks.delete(c.id);
                this.set({});
                this.host.onReadFailed?.(err);
            },
        );
    }

    /** Marks conversations read with one request: shown at once, taken back
     * when it fails. Returns how many the server marked. */
    async readMany(choice: ReadChoice): Promise<number> {
        const rows = this.rows.filter((c) =>
            'ids' in choice
                ? choice.ids.includes(c.id)
                : compareTime(c.last_message_at, choice.asOf) <= 0,
        );
        const marks = this.mark(
            rows.filter((c) => c.unread_count > 0 && c.access !== 'read_only'),
        );
        this.set({});
        try {
            const n = await this.o.api.readMany(choice);
            this.settle(marks.values());
            this.reload();
            return n;
        } catch (err) {
            for (const [id, m] of marks)
                if (this.marks.get(id) === m) this.marks.delete(id);
            this.set({});
            throw err;
        }
    }

    private mark(of: Conversation[]): Map<string, ReadMark> {
        const out = new Map<string, ReadMark>();
        for (const c of of) {
            const m = { at: c.last_message_at };
            this.marks.set(c.id, m);
            out.set(c.id, m);
        }
        return out;
    }

    private settle(marks: Iterable<ReadMark>): void {
        const mine = new Set(marks);
        const read = (c: Conversation) =>
            mine.has(this.marks.get(c.id) as ReadMark) ? this.masked(c) : c;
        this.rows = this.rows.map(read);
        if (this.thread)
            this.thread = {
                ...this.thread,
                conversation: read(this.thread.conversation),
            };
        for (const m of mine) m.settled = Date.now();
        this.set({});
    }

    /** c without the unread count somebody here just read; a newer message
     * counts again. */
    private masked(c: Conversation): Conversation {
        const m = this.marks.get(c.id);
        if (!m || c.unread_count === 0) return c;
        if (compareTime(c.last_message_at, m.at) > 0) return c;
        // The same object each time: rows that did not change stay as drawn.
        const known = this.maskedRows.get(c);
        if (known) return known;
        const read = { ...c, unread_count: 0 };
        this.maskedRows.set(c, read);
        return read;
    }

    private set(patch: Partial<InboxState>): void {
        for (const [id, m] of this.marks)
            if (m.settled && Date.now() - m.settled > MARK_MS)
                this.marks.delete(id);
        const d = this.thread;
        const c = d && this.masked(d.conversation);
        this.state = {
            ...this.state,
            ...patch,
            rows: this.rows.map((r) => this.masked(r)),
            thread:
                d && c !== d.conversation
                    ? { ...d, conversation: c as Conversation }
                    : d,
        };
        this.listeners.forEach((fn) => fn());
    }
}
