import { ApiError } from '@/api/errors';
import {
    backoff,
    discard,
    enqueue,
    markFailed,
    markSending,
    markSent,
    MAX_AUTO_ATTEMPTS,
    nextDue,
    OutboxStore,
    parseOutbox,
    retry,
    type OutboxItem,
} from '@/outbox/outbox';
import { replyBody, sendItem } from '@/outbox/send';

const base = (id: string, conversationId: string, at: string) => ({
    id,
    workspaceId: 'ws',
    conversationId,
    payload: { type: 'text' as const, body: id },
    createdAt: at,
});

function three(): OutboxItem[] {
    let items = enqueue([], base('a1', 'A', '2026-11-29T10:00:00Z'));
    items = enqueue(items, base('a2', 'A', '2026-11-29T10:00:01Z'));
    items = enqueue(items, base('b1', 'B', '2026-11-29T10:00:02Z'));
    return items;
}

describe('outbox', () => {
    it('sends one at a time, in order per conversation', () => {
        let items = three();
        expect(nextDue(items, 'ws', 0)?.id).toBe('a1');
        items = markSending(items, 'a1');
        expect(nextDue(items, 'ws', 0)).toBeNull();
        items = markSent(items, 'a1');
        expect(nextDue(items, 'ws', 0)?.id).toBe('a2');
        expect(nextDue(items, 'other', 0)).toBeNull();
    });

    it('a failed message holds back its conversation, not others', () => {
        let items = markSending(three(), 'a1');
        items = markFailed(items, 'a1', new ApiError(503, 'x', 'down'), 1000);
        const a1 = items.find((i) => i.id === 'a1')!;
        expect(a1.state).toBe('failed');
        expect(a1.blocked).toBe(false);
        expect(a1.nextAttemptAt).toBe(1000 + backoff(1));
        // a2 waits behind a1; b1 goes first.
        expect(nextDue(items, 'ws', 1000)?.id).toBe('b1');
        expect(nextDue(items, 'ws', 1000 + backoff(1))?.id).toBe('a1');
    });

    it('a refusal blocks until the person retries', () => {
        let items = markSending(three(), 'a1');
        items = markFailed(
            items,
            'a1',
            new ApiError(409, 'CONTACT_OPTED_OUT', 'opted out'),
            0,
        );
        expect(items[0]).toMatchObject({
            blocked: true,
            error: { code: 'CONTACT_OPTED_OUT' },
        });
        expect(nextDue(items, 'ws', 1e15)?.id).toBe('b1');
        items = retry(items, 'a1');
        expect(items[0]).toMatchObject({
            state: 'queued',
            blocked: false,
            attempts: 0,
        });
        expect(nextDue(items, 'ws', 0)?.id).toBe('a1');
        expect(discard(items, 'a1').map((i) => i.id)).toEqual(['a2', 'b1']);
    });

    it('"send anyway" after somebody else wrote no longer names what was seen', () => {
        const refused = (code: string) => {
            const items = markSending(
                enqueue([], { ...base('a1', 'A', ''), seen: 'm1' }),
                'a1',
            );
            return retry(
                markFailed(items, 'a1', new ApiError(409, code, ''), 0),
                'a1',
            )[0]!.seen;
        };
        expect(refused('CONVERSATION_ADVANCED')).toBeUndefined();
        expect(refused('CONTACT_OPTED_OUT')).toBe('m1');
    });

    it('offline failures retry at once when back, without blocking', () => {
        let items = markSending(three(), 'a1');
        items = markFailed(
            items,
            'a1',
            new TypeError('Network request failed'),
            50,
        );
        expect(items[0]).toMatchObject({
            blocked: false,
            nextAttemptAt: 50,
            error: { code: 'network' },
        });
    });

    it('stops retrying by itself after MAX_AUTO_ATTEMPTS', () => {
        let items = three();
        for (let i = 0; i < MAX_AUTO_ATTEMPTS; i++) {
            items = markSending(items, 'a1');
            items = markFailed(items, 'a1', new ApiError(500, 'x', ''), 0);
        }
        expect(items[0]?.blocked).toBe(true);
    });

    it('backoff grows to a minute', () => {
        expect(backoff(1)).toBe(2000);
        expect(backoff(3)).toBe(8000);
        expect(backoff(20)).toBe(60_000);
    });

    it('survives a restart: sending items are queued again', () => {
        const items = markSending(three(), 'a1');
        const back = parseOutbox(JSON.stringify(items));
        expect(back[0]?.state).toBe('queued');
        expect(parseOutbox('{broken')).toEqual([]);
        expect(parseOutbox(JSON.stringify([{ id: 1 }]))).toEqual([]);
    });

    it('the store notifies subscribers', () => {
        const store = new OutboxStore(false);
        const fn = jest.fn();
        store.subscribe(fn);
        store.update((l) => enqueue(l, base('x', 'X', '2026-11-29T10:00:00Z')));
        expect(fn).toHaveBeenCalledTimes(1);
        expect(store.snapshot).toHaveLength(1);
    });

    it('says which message the writer saw last', async () => {
        const POST = jest.fn().mockResolvedValue({
            data: { data: { id: 'sent' } },
            response: { ok: true, status: 202 },
        });
        const send = (item: OutboxItem) =>
            sendItem({ POST } as never, {} as never, item).then(
                () => POST.mock.lastCall![1].body,
            );
        const item = enqueue([], { ...base('a', 'A', ''), seen: 'm1' })[0]!;
        const body = { type: 'text', text: { body: 'a' } };
        expect(await send(item)).toEqual({ ...body, if_last_message_id: 'm1' });
        expect(await send({ ...item, seen: undefined })).toEqual(body);
    });

    it('builds the reply bodies', () => {
        const item = enqueue([], base('a', 'A', '2026-11-29T10:00:00Z'))[0]!;
        expect(replyBody(item)).toEqual({ type: 'text', text: { body: 'a' } });
        expect(
            replyBody(
                {
                    ...item,
                    payload: {
                        type: 'media',
                        media: {
                            uri: 'file:///x.pdf',
                            filename: 'x.pdf',
                            mimeType: 'application/pdf',
                            kind: 'document',
                            caption: 'Invoice',
                        },
                    },
                },
                'media-1',
            ),
        ).toEqual({
            type: 'document',
            media: { id: 'media-1', filename: 'x.pdf', caption: 'Invoice' },
        });
        expect(
            replyBody({
                ...item,
                payload: {
                    type: 'template',
                    name: 'order',
                    language: 'tr',
                    params: { body: ['A'] },
                    preview: '',
                },
            }),
        ).toEqual({
            type: 'template',
            template: {
                name: 'order',
                language: 'tr',
                params: { body: ['A'] },
            },
        });
    });
});
