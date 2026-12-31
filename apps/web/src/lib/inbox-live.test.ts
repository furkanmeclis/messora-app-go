import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
    compareTime,
    InboxStore,
    isWaitingList,
    mergeFirstPage,
    mergeMessages,
    mergeRows,
    rowOrder,
    type InboxApi,
    type InboxHost,
    type InboxPage,
    type LiveEvent,
    type Part,
    type ReadChoice,
    type RowsPage,
    type ThreadPatch,
} from './inbox-live.ts';
import type { Conversation, InboxMessage } from './types';

const at = (n: number) =>
    `2026-12-01T10:${String(n).padStart(2, '0')}:00.000001Z`;

/** Conversation id, whose last message came at minute n. */
const row = (id: string, n: number, more: Partial<Conversation> = {}) =>
    ({
        id,
        last_message_at: at(n),
        waiting_since: at(n),
        unread_count: 0,
        status: 'open',
        assignee: null,
        owner_type: 'human',
        ai_mode: 'off',
        ai_status: 'idle',
        pending_handoff_id: null,
        contact: { id: `contact-${id}` },
        phone_number: { account_id: 'account' },
        ...more,
    }) as unknown as Conversation;
const msg = (id: string) => ({ id }) as InboxMessage;
const ids = (rows: { id: string }[]) => rows.map((r) => r.id).join('');

const updated = (c: Conversation, more = {}): LiveEvent => ({
    type: 'conversation.updated',
    conversation_id: c.id,
    unread_count: c.unread_count,
    status: c.status,
    assignee_id: c.assignee?.id ?? null,
    owner_type: c.owner_type,
    ai_mode: c.ai_mode,
    ai_status: c.ai_status,
    pending_handoff: false,
    last_message_at: c.last_message_at,
    ...more,
});

type Call<T> = {
    resolve: (v: T) => void;
    reject: (e: unknown) => void;
    signal?: AbortSignal;
};

/** A server whose answers the test gives, and what it was asked. */
function fakeApi() {
    const log = {
        rows: [] as ({
            query: string;
            ids?: string[];
            cursor?: string;
        } & Call<RowsPage>)[],
        thread: [] as ({
            id: string;
            parts: Part[];
        } & Call<ThreadPatch | null>)[],
        read: [] as ({ id: string } & Call<void>)[],
        many: [] as ({ choice: ReadChoice } & Call<number>)[],
    };
    const ask = <T, A>(to: (A & Call<T>)[], a: A, signal?: AbortSignal) =>
        new Promise<T>((resolve, reject) => {
            to.push({ ...a, resolve, reject, signal });
            signal?.addEventListener('abort', () =>
                reject(new Error('aborted')),
            );
        });
    const api: InboxApi = {
        rows: (query, of, signal) => ask(log.rows, { query, ...of }, signal),
        thread: (id, parts, _known, signal) =>
            ask(log.thread, { id, parts }, signal),
        read: (id) => ask(log.read, { id }),
        readMany: (choice) => ask(log.many, { choice }),
    };
    return { api, log };
}

function open(
    page: Partial<InboxPage> = {},
    { hidden, ...host }: InboxHost & { hidden?: () => boolean } = {},
) {
    const { api, log } = fakeApi();
    const store = new InboxStore(
        { query: '', rows: [], more: false, thread: null, now: 0, ...page },
        {
            api,
            can: {
                canOpenSources: false,
                canManageTickets: false,
            },
            hidden,
        },
    );
    store.connect(host);
    store.start();
    return { store, log };
}

/** Lets timers of ms run and the promises after them settle. */
async function pass(ms = 0) {
    mock.timers.tick(ms);
    for (let i = 0; i < 20; i++) await Promise.resolve();
}

const timed = (name: string, fn: () => Promise<void>) =>
    test(name, async () => {
        mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
        try {
            await fn();
        } finally {
            mock.timers.reset();
        }
    });

test('times compare to the microsecond', () => {
    assert.ok(
        compareTime('2026-12-01T10:00:00.000001Z', '2026-12-01T10:00:00Z') > 0,
    );
    assert.ok(
        compareTime('2026-12-01T10:00:00.12Z', '2026-12-01T10:00:00.120001Z') <
            0,
    );
    assert.equal(
        compareTime('2026-12-01T10:00:00.1Z', '2026-12-01T10:00:00.100Z'),
        0,
    );
});

test('a row moves to its place, and one the server no longer returns leaves', () => {
    const rows = [row('a', 5), row('b', 4), row('c', 3)];
    const got = mergeRows(rows, false, ['b', 'c'], [row('c', 9)], false);
    assert.equal(ids(got), 'ca');
    // What belongs under the loaded pages waits for its page.
    assert.equal(
        ids(
            mergeRows(
                rows,
                true,
                ['d', 'e'],
                [row('d', 1), row('e', 4)],
                false,
            ),
        ),
        'aebc',
    );
    assert.equal(
        ids(mergeRows(rows, false, ['d'], [row('d', 1)], false)),
        'abcd',
    );
    // Who waits longest comes first in the waiting list.
    const waiting = [row('c', 3), row('b', 4)];
    assert.equal(
        ids(mergeRows(waiting, false, ['a'], [row('a', 5)], true)),
        'cba',
    );
});

test('the first page is replaced, further pages stay under it', () => {
    const rows = [row('a', 9), row('b', 8), row('c', 7), row('d', 2)];
    const got = mergeFirstPage(
        rows,
        true,
        { items: [row('e', 10), row('a', 9), row('c', 7)], more: true },
        false,
    );
    assert.equal(ids(got.items), 'eacd');
    assert.equal(got.more, true);
    assert.deepEqual(
        mergeFirstPage(rows, true, { items: [], more: false }, false),
        { items: [], more: false },
    );
});

test('messages that left the newest page stay in the thread', () => {
    const old = { messages: ['4', '3', '2', '1'].map(msg), nextCursor: '1' };
    const got = mergeMessages(old, {
        messages: ['5', '4', '3'].map(msg),
        nextCursor: '3',
    });
    assert.equal(ids(got.messages), '54321');
    assert.equal(got.nextCursor, '1');
    // After a gap longer than a page only the new page is sure.
    const gap = { messages: ['9', '8'].map(msg), nextCursor: '8' };
    assert.deepEqual(mergeMessages(old, gap), gap);
});

timed('a burst of events asks once, only for the rows it names', async () => {
    const { store, log } = open({
        query: 'unread=1',
        rows: [row('a', 5), row('b', 4), row('c', 3)],
    });
    for (let i = 0; i < 10; i++) {
        store.event({ type: 'message.created', conversation_id: 'c' });
        store.event(updated(row('b', 6)));
    }
    assert.equal(log.rows.length, 0);
    await pass(250);
    assert.equal(log.rows.length, 1);
    assert.equal(log.rows[0]!.query, 'unread=1');
    assert.deepEqual(log.rows[0]!.ids, ['c', 'b']);
    // b no longer matches the filters (or is not visible any more).
    log.rows[0]!.resolve({ items: [row('c', 8)], more: false });
    await pass();
    assert.equal(ids(store.getState().rows), 'ca');
    assert.equal(log.thread.length, 0);
    // In a steady stream at most one request a second.
    store.event({ type: 'message.created', conversation_id: 'a' });
    await pass(300);
    assert.equal(log.rows.length, 1);
    await pass(700);
    assert.equal(log.rows.length, 2);
});

timed('ticks, unknown events and known snapshots ask for nothing', async () => {
    const { store, log } = open({ rows: [row('a', 5)] });
    store.event({ type: 'message.status', conversation_id: 'a' });
    store.event({ type: 'campaign.updated' });
    store.event({ ...updated(row('a', 5)), synced: true });
    await pass(5000);
    assert.equal(log.rows.length, 0);
    store.event({ ...updated(row('a', 5, { unread_count: 2 })), synced: true });
    await pass(1000);
    assert.equal(log.rows.length, 1);
});

timed('a hidden tab gathers and reads once when it is seen again', async () => {
    let hidden = true;
    const { store, log } = open(
        { rows: [row('a', 5)] },
        { hidden: () => hidden },
    );
    for (let i = 0; i < 60; i++)
        store.event({ type: 'message.created', conversation_id: `c${i}` });
    await pass(60_000);
    assert.equal(log.rows.length, 0);
    hidden = false;
    store.wake();
    await pass(1000);
    assert.equal(log.rows.length, 1);
    // Too many to name: the first page.
    assert.equal(log.rows[0]!.ids, undefined);
});

timed('a failed read is tried again', async () => {
    const { store, log } = open({ rows: [row('a', 5)] });
    store.event({ type: 'message.created', conversation_id: 'a' });
    await pass(250);
    log.rows[0]!.reject(new Error('busy'));
    await pass();
    await pass(1000);
    assert.equal(log.rows.length, 1);
    await pass(5000);
    assert.deepEqual(log.rows[1]!.ids, ['a']);
});

timed('many conversations read in bulk: the list is read again', async () => {
    const { store, log } = open({
        rows: [row('a', 5, { unread_count: 1 }), row('b', 1)],
        more: true,
    });
    store.event({ type: 'conversation.updated' });
    await pass(250);
    assert.equal(log.rows[0]!.ids, undefined);
    log.rows[0]!.resolve({ items: [row('a', 5)], more: true });
    await pass();
    assert.equal(store.getState().rows[0]!.unread_count, 0);
    // The rows under the first page, too.
    assert.deepEqual(log.rows[1]!.ids, ['b']);
});

const core = (c: Conversation, ...m: string[]): ThreadPatch => ({
    conversation: c,
    messages: m.map(msg),
});

timed(
    'clicking quickly through conversations: the newest one wins',
    async () => {
        const { store, log } = open({
            rows: [row('a', 5), row('b', 4), row('c', 3)],
        });
        store.open('a');
        store.open('b');
        store.open('c');
        assert.equal(log.thread.length, 3);
        assert.equal(log.thread[0]!.signal?.aborted, true);
        assert.equal(log.thread[1]!.signal?.aborted, true);
        assert.equal(log.thread[2]!.signal?.aborted, false);
        // The answers come late and out of order.
        log.thread[2]!.resolve(core(row('c', 3), 'c1'));
        log.thread[0]!.resolve(core(row('a', 5), 'a1'));
        await pass();
        const s = store.getState();
        assert.equal(s.selected, 'c');
        assert.equal(s.status, 'ready');
        assert.equal(s.thread?.conversation.id, 'c');
        // Only the one that stayed open loads what is around it.
        await pass(1000);
        assert.equal(log.thread.length, 4);
        assert.equal(log.thread[3]!.id, 'c');
        assert.ok(log.thread[3]!.parts.includes('convNotes'));
        assert.ok(log.thread[3]!.parts.includes('templates'));
        assert.ok(!log.thread[3]!.parts.includes('messages'));
    },
);

timed('templates are not read again for the next conversation', async () => {
    const { store, log } = open({ rows: [row('a', 5), row('b', 4)] });
    store.open('a');
    log.thread[0]!.resolve(core(row('a', 5)));
    await pass();
    await pass(400);
    log.thread[1]!.resolve({ templates: [], quickReplies: [] });
    await pass();
    store.open('b');
    log.thread[2]!.resolve(core(row('b', 4)));
    await pass();
    await pass(400);
    assert.ok(!log.thread[3]!.parts.includes('templates'));
});

timed('an event changes only its part of the open conversation', async () => {
    const { store, log } = open({ rows: [row('a', 5), row('b', 4)] });
    store.open('a');
    log.thread[0]!.resolve(core(row('a', 5), 'm1'));
    await pass();
    await pass(400);
    log.thread[1]!.resolve({});
    await pass(2000);
    store.event({ type: 'message.created', conversation_id: 'b' });
    await pass(200);
    assert.equal(log.thread.length, 2);
    store.event({ type: 'message.created', conversation_id: 'a' });
    await pass(200);
    assert.deepEqual(log.thread[2]!.parts, ['messages']);
    log.thread[2]!.resolve({ messages: ['m2', 'm1'].map(msg) });
    await pass();
    assert.equal(ids(store.getState().thread?.messages ?? []), 'm2m1');
    // It is no longer visible.
    store.event(updated(row('a', 6)));
    await pass(1000);
    log.thread[3]!.resolve(null);
    await pass();
    assert.equal(store.getState().status, 'missing');
    assert.equal(store.getState().thread, null);
});

const unread = (id: string, n: number, count = 2) =>
    row(id, n, { unread_count: count });

timed(
    'opening shows it read at once; an older answer does not undo it',
    async () => {
        const { store, log } = open({ rows: [unread('a', 5), unread('b', 4)] });
        const count = () =>
            store.getState().rows.find((r) => r.id === 'a')?.unread_count;
        store.event({ type: 'message.created', conversation_id: 'a' });
        await pass(250);
        store.open('a');
        log.thread[0]!.resolve(core(unread('a', 5)));
        await pass();
        assert.equal(log.read.length, 1);
        assert.equal(count(), 0);
        assert.equal(store.getState().thread?.conversation.unread_count, 0);
        // The rows were asked for before the read.
        log.rows[0]!.resolve({ items: [unread('a', 5)], more: false });
        await pass();
        assert.equal(count(), 0);
        log.read[0]!.resolve();
        await pass();
        assert.equal(count(), 0);
        assert.equal(store.getState().rows[1]!.unread_count, 2);
        // A newer message counts again (and is read, as it is on the screen).
        store.event({ type: 'message.created', conversation_id: 'a' });
        await pass(1000);
        log.rows[1]!.resolve({ items: [unread('a', 7, 1)], more: false });
        await pass();
        assert.equal(count(), 1);
    },
);

timed('a read that fails goes back, says so and is not repeated', async () => {
    const failed: unknown[] = [];
    const { store, log } = open(
        { rows: [unread('a', 5)] },
        { onReadFailed: (e) => failed.push(e) },
    );
    store.open('a');
    log.thread[0]!.resolve(core(unread('a', 5)));
    await pass();
    assert.equal(store.getState().rows[0]!.unread_count, 0);
    log.read[0]!.reject(new Error('no'));
    await pass();
    assert.equal(store.getState().rows[0]!.unread_count, 2);
    assert.equal(failed.length, 1);
    await pass(5000);
    assert.equal(log.read.length, 1);
});

timed('bulk read: at once, and back when it fails', async () => {
    const { store, log } = open({
        rows: [unread('a', 5), unread('b', 4), unread('c', 3)],
    });
    const counts = () => store.getState().rows.map((r) => r.unread_count);
    const first = store.readMany({ ids: ['a', 'c'] });
    assert.deepEqual(counts(), [0, 2, 0]);
    log.many[0]!.reject(new Error('no'));
    await assert.rejects(first);
    assert.deepEqual(counts(), [2, 2, 2]);

    // "All": what came after the count was shown stays unread.
    const all = store.readMany({ query: '', asOf: at(4), count: 2 });
    assert.deepEqual(counts(), [2, 0, 0]);
    log.many[1]!.resolve(2);
    assert.equal(await all, 2);
    await pass(250);
    assert.equal(log.rows[0]!.ids, undefined);
});

timed(
    'a page rendered for an earlier address brings nothing back',
    async () => {
        const { store, log } = open({ rows: [row('a', 5), row('b', 4)] });
        store.open('b');
        log.thread[0]!.resolve(core(row('b', 4), 'm1'));
        await pass();
        store.fromServer(
            {
                query: '',
                rows: [row('a', 9)],
                more: false,
                selected: 'a',
                thread: null,
                now: 1,
            },
            'b',
        );
        assert.equal(store.getState().thread?.conversation.id, 'b');
        assert.equal(ids(store.getState().rows), 'a');
        // Other filters: another list, nothing of the old one.
        store.fromServer(
            {
                query: 'status=closed',
                rows: [row('z', 1)],
                more: false,
                thread: null,
                now: 1,
            },
            undefined,
        );
        assert.equal(ids(store.getState().rows), 'z');
        assert.equal(store.getState().status, 'none');
    },
);

timed(
    'departments: a row that left the scope goes before any request',
    async () => {
        const { store, log } = open(
            { rows: [row('a', 5), row('b', 4)] },
            {
                departments: {
                    id: 'u1',
                    departments: ['sales'],
                    readAll: false,
                },
            },
        );
        store.event(
            updated(row('a', 6), {
                department_id: 'support',
                routing_state: 'placed',
            }),
        );
        assert.equal(ids(store.getState().rows), 'b');
        assert.equal(log.rows.length, 0);
    },
);

timed('the next page goes under the last row', async () => {
    const { store, log } = open({
        rows: [row('a', 9), row('b', 8)],
        more: true,
    });
    void store.loadMore();
    void store.loadMore();
    assert.equal(log.rows.length, 1);
    assert.equal(log.rows[0]!.cursor, 'b');
    log.rows[0]!.resolve({ items: [row('c', 3), row('d', 2)], more: false });
    await pass();
    assert.equal(ids(store.getState().rows), 'abcd');
    assert.equal(store.getState().more, false);
});

const refused = { status: 429, retryAfter: 4 };

timed(
    'refused for too many requests: the list stays, asked again in time',
    async () => {
        const { store, log } = open({ rows: [row('a', 5), row('b', 4)] });
        store.event({ type: 'message.created', conversation_id: 'b' });
        await pass(250);
        log.rows[0]!.reject(refused);
        await pass();
        assert.equal(ids(store.getState().rows), 'ab');
        assert.equal(store.getState().listBusy, false);
        await pass(3900);
        assert.equal(log.rows.length, 1);
        await pass(2200);
        assert.deepEqual(log.rows[1]!.ids, ['b']);
        log.rows[1]!.resolve({ items: [row('b', 9)], more: false });
        await pass();
        assert.equal(ids(store.getState().rows), 'ba');
    },
);

timed('refused while opening: says so, waits and opens it', async () => {
    const { store, log } = open({ rows: [row('a', 5), row('b', 4)] });
    store.open('a');
    log.thread[0]!.reject(refused);
    await pass();
    assert.equal(store.getState().status, 'loading');
    assert.equal(store.getState().threadBusy, true);
    await pass(6000);
    log.thread[1]!.resolve(core(row('a', 5), 'm1'));
    await pass();
    assert.equal(store.getState().status, 'ready');
    assert.equal(store.getState().threadBusy, false);
    // Whoever went on meanwhile is not brought back.
    store.open('b');
    log.thread[2]!.reject(refused);
    await pass();
    store.open(undefined);
    await pass(10_000);
    assert.equal(log.thread.filter((c) => c.id === 'b').length, 1);
    assert.equal(store.getState().status, 'none');
});

timed(
    'refused parts of the open conversation are asked for again',
    async () => {
        const { store, log } = open({ rows: [row('a', 5)] });
        store.open('a');
        log.thread[0]!.resolve(core(row('a', 5), 'm1'));
        await pass();
        await pass(400);
        log.thread[1]!.resolve({
            events: [],
            missed: { parts: ['notes'], retryAfter: 4 },
        });
        await pass();
        assert.ok(!('missed' in store.getState().thread!));
        await pass(3900);
        assert.equal(log.thread.length, 2);
        await pass(2200);
        assert.deepEqual(log.thread[2]!.parts, ['notes']);
    },
);

timed('a page the limit refused fills itself, and hides nothing', async () => {
    const { store, log } = open({
        selected: 'a',
        busy: { list: true, thread: true },
    });
    assert.equal(store.getState().listBusy, true);
    assert.equal(store.getState().status, 'loading');
    await pass(250);
    log.rows[0]!.resolve({ items: [row('a', 5)], more: false });
    log.thread[0]!.resolve(core(row('a', 5), 'm1'));
    await pass();
    assert.equal(store.getState().listBusy, false);
    assert.equal(store.getState().status, 'ready');
    // The same page again, refused this time: what is there stays.
    store.fromServer(
        {
            query: '',
            rows: [],
            more: false,
            selected: 'a',
            thread: null,
            now: 1,
            busy: { list: true, thread: true },
        },
        'a',
    );
    assert.equal(ids(store.getState().rows), 'a');
    assert.equal(store.getState().listBusy, false);
    assert.equal(store.getState().thread?.conversation.id, 'a');
    await pass(1000);
    assert.equal(log.rows.length, 2);
});

timed('marking read waits for the limit, the count stays gone', async () => {
    const failed: unknown[] = [];
    const { store, log } = open(
        { rows: [unread('a', 5)] },
        { onReadFailed: (e) => failed.push(e) },
    );
    store.open('a');
    log.thread[0]!.resolve(core(unread('a', 5)));
    await pass();
    log.read[0]!.reject(refused);
    await pass();
    assert.equal(store.getState().rows[0]!.unread_count, 0);
    await pass(6000);
    log.read[1]!.resolve();
    await pass();
    assert.equal(failed.length, 0);
    // The echo of it does not read the conversation again.
    const asked = log.thread.length;
    store.event(updated(row('a', 5)));
    await pass(2000);
    assert.ok(
        log.thread.slice(asked).every((c) => !c.parts.includes('conversation')),
    );
});

timed('a message whose own event was missed is read all the same', async () => {
    const { store, log } = open({ rows: [row('a', 5)] });
    store.open('a');
    log.thread[0]!.resolve(core(row('a', 5), 'm1'));
    await pass();
    await pass(400);
    log.thread[1]!.resolve({});
    await pass(2000);
    store.event(updated(row('a', 6)));
    await pass(150);
    assert.deepEqual(log.thread[2]!.parts, ['conversation']);
    log.thread[2]!.resolve({ conversation: row('a', 6) });
    await pass();
    await pass(1000);
    assert.deepEqual(log.thread[3]!.parts, ['messages']);
});

timed(
    'a label that comes later, or is corrected, is read with the messages',
    async () => {
        const c = row('a', 1);
        const { store, log } = open({
            rows: [c],
            selected: 'a',
            thread: { conversation: c, messages: [msg('m1')] },
        });
        const asked = log.thread.length;
        store.event({
            type: 'message.updated',
            conversation_id: 'a',
            message_id: 'm1',
            changed: 'auto_reply',
        });
        await pass(1000);
        assert.ok(
            log.thread.slice(asked).some((r) => r.parts.includes('messages')),
        );
        store.stop();
    },
);

test('handed-over conversations: the longest wait first, without a wait by the last customer message', () => {
    assert.equal(isWaitingList('ai=waiting_human'), true);
    assert.equal(isWaitingList('ai=ai'), false);
    const answered = {
        ...row('x', 0),
        waiting_since: null,
        last_inbound_at: at(3),
    };
    const order = rowOrder(true);
    assert.deepEqual(
        ids([row('late', 4), answered, row('early', 2)].sort(order)),
        'earlyxlate',
    );
});
