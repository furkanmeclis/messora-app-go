import {
    useInfiniteQuery,
    useMutation,
    useQuery,
    useQueryClient,
    type InfiniteData,
    type QueryClient,
} from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import { unwrap, type Schemas } from '@/api/client';
import { ApiError } from '@/api/errors';
import { qk, type ConversationFilters } from '@/api/keys';
import { useApi } from '@/api/use-api';
import { noteMoment } from '@/review/review';

import { reactInPages } from './chat/reactions';
import { readTabCounts, type TabCounts } from './counts';
import { purgeConversation } from './list-logic';

type Conversation = Schemas['Conversation'];
type Page<T> = { data: T[]; next?: string };

const PAGE = 30;

/** Whether a conversation matches the list filters (for local updates). */
export function matchesFilters(
    c: Conversation,
    f: ConversationFilters,
    me: string | undefined,
    tagContacts?: Set<string>,
): boolean {
    if (f.status && f.status !== 'all' && c.status !== f.status) return false;
    if (f.assignee === 'me' && c.assignee?.id !== me) return false;
    if (f.assignee === 'unassigned' && c.assignee) return false;
    if (f.unread && c.unread_count === 0) return false;
    // The server decides which windows end soon; a row only leaves here
    // when its window is gone.
    if (f.window === 'closing' && !c.window_open) return false;
    if (f.ai === 'waiting_human' && !c.pending_handoff_id) return false;
    if (tagContacts && !tagContacts.has(c.contact.id)) return false;
    if (f.departmentId && c.department?.id !== f.departmentId) return false;
    return true;
}

/** The API's query for the filters ("all" assignees and statuses drop). */
export function conversationQuery(f: ConversationFilters) {
    return {
        ...(f.status && f.status !== 'all' ? { status: f.status } : {}),
        ...(f.assignee === 'me' || f.assignee === 'unassigned'
            ? { assignee: f.assignee }
            : {}),
        ...(f.unread ? { unread: true } : {}),
        ...(f.window ? { window: f.window } : {}),
        ...(f.ai ? { ai: f.ai } : {}),
        ...(f.q?.trim() ? { q: f.q.trim() } : {}),
        ...(f.departmentId ? { department_id: f.departmentId } : {}),
    };
}

/** The conversation list (cursor pages, newest activity first). */
export function useConversations(f: ConversationFilters) {
    const { api, ws } = useApi();
    return useInfiniteQuery({
        queryKey: qk.conversations(ws.id, f),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (last: Page<Conversation>) => last.next,
        queryFn: async ({ pageParam }): Promise<Page<Conversation>> => {
            const res = await unwrap(
                api.GET('/conversations', {
                    params: {
                        query: {
                            ...conversationQuery(f),
                            limit: PAGE,
                            ...(pageParam ? { cursor: pageParam } : {}),
                        },
                    },
                }),
            );
            return { data: res.data, next: res.meta.next_cursor };
        },
    });
}

/** Open conversations with unread messages (the tab badge; first 100). */
export function useUnreadConversationCount(): number {
    const { api, ws } = useApi();
    const q = useQuery({
        queryKey: [...qk.conversations(ws.id), 'unread-count'],
        staleTime: 30_000,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/conversations', {
                        params: {
                            query: { status: 'open', unread: true, limit: 100 },
                        },
                    }),
                )
            ).data.length,
    });
    return q.data ?? 0;
}

/** Open conversations handed over that nobody has taken (up to 100). */
export function useWaitingHumanCount(): number {
    const { api, ws } = useApi();
    const q = useQuery({
        queryKey: [...qk.conversations(ws.id), 'waiting-human-count'],
        staleTime: 30_000,
        queryFn: async () =>
            (await unwrap(api.GET('/conversations/unread-count'))).data
                .waiting_human ?? 0,
    });
    return q.data ?? 0;
}

/**
 * How many open conversations each tab holds; 100 means "100 or more".
 * Empty on an older server, and without a number it could not count in time.
 */
export function useTabCounts(): TabCounts {
    const { api, ws } = useApi();
    const q = useQuery({
        queryKey: [...qk.conversations(ws.id), 'counts'],
        staleTime: 30_000,
        retry: false,
        meta: { persist: false },
        queryFn: () => readTabCounts(api),
    });
    return q.data ?? {};
}

/**
 * Contacts with a tag: the list's label filter. Conversations carry no
 * tags, so the app intersects with the tag's contacts (first 500).
 */
export function useTagContacts(tagId: string | undefined) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: qk.tagContacts(ws.id, tagId ?? '-'),
        enabled: Boolean(tagId),
        staleTime: 60_000,
        queryFn: async () => {
            const ids = new Set<string>();
            let cursor: string | undefined;
            for (let i = 0; i < 5; i++) {
                const res = await unwrap(
                    api.GET('/contacts', {
                        params: {
                            query: {
                                tag_id: tagId!,
                                limit: 100,
                                ...(cursor ? { cursor } : {}),
                            },
                        },
                    }),
                );
                res.data.forEach((c) => ids.add(c.id));
                cursor = res.meta.next_cursor;
                if (!cursor) break;
            }
            return [...ids];
        },
    });
}

export function useConversation(id: string) {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    return useQuery({
        queryKey: qk.conversation(ws.id, id),
        // Start from the list's copy while the conversation loads.
        initialData: () => findInLists(queryClient, ws.id, id),
        initialDataUpdatedAt: 0,
        queryFn: async () => {
            try {
                return (
                    await unwrap(
                        api.GET('/conversations/{conversationId}', {
                            params: { path: { conversationId: id } },
                        }),
                    )
                ).data;
            } catch (err) {
                // Gone or out of my scope (Departments mode): nothing of it
                // stays on the device.
                if (err instanceof ApiError && err.status === 404)
                    purgeConversation(queryClient, ws.id, id, true);
                throw err;
            }
        },
    });
}

function findInLists(
    queryClient: QueryClient,
    ws: string,
    id: string,
): Conversation | undefined {
    for (const [, data] of queryClient.getQueriesData<
        InfiniteData<Page<Conversation>>
    >({ queryKey: qk.conversations(ws) })) {
        for (const p of data?.pages ?? []) {
            const c = p.data.find((x) => x.id === id);
            if (c) return c;
        }
    }
    return undefined;
}

/** Writes a changed conversation into every cached list and its own key. */
export function applyConversation(
    queryClient: QueryClient,
    ws: string,
    c: Conversation,
) {
    // Some answers leave out whether automatic replies are recognised.
    queryClient.setQueryData<Conversation>(
        qk.conversation(ws, c.id),
        (old) => ({
            ...c,
            auto_reply_recognition:
                c.auto_reply_recognition ?? old?.auto_reply_recognition,
        }),
    );
    queryClient.setQueriesData<InfiniteData<Page<Conversation>>>(
        { queryKey: qk.conversations(ws) },
        (data) =>
            // The numbers of the chips live under the same key.
            data?.pages && {
                ...data,
                pages: data.pages.map((p) => ({
                    ...p,
                    data: p.data.map((x) => (x.id === c.id ? c : x)),
                })),
            },
    );
}

/** Messages, newest page first; older pages come with fetchNextPage. */
export function useMessages(id: string) {
    const { api, ws } = useApi();
    return useInfiniteQuery({
        queryKey: qk.messages(ws.id, id),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (last: Page<Schemas['InboxMessage']>) => last.next,
        // Only the newest page is kept offline (a long thread stays small).
        maxPages: 10,
        queryFn: async ({ pageParam }) => {
            const res = await unwrap(
                api.GET('/conversations/{conversationId}/messages', {
                    params: {
                        path: { conversationId: id },
                        query: {
                            limit: 40,
                            ...(pageParam ? { cursor: pageParam } : {}),
                        },
                    },
                }),
            );
            return { data: res.data, next: res.meta.next_cursor };
        },
    });
}

export function useNotes(id: string) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: qk.notes(ws.id, id),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/conversations/{conversationId}/notes', {
                        params: { path: { conversationId: id } },
                    }),
                )
            ).data,
    });
}

export function useEvents(id: string) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: qk.events(ws.id, id),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/conversations/{conversationId}/events', {
                        params: { path: { conversationId: id } },
                    }),
                )
            ).data,
    });
}

/** Approved templates of a WhatsApp account (for closed windows). */
export function useTemplates(accountId: string | undefined) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: qk.templates(ws.id, accountId ?? '-'),
        enabled: Boolean(accountId),
        staleTime: 5 * 60_000,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/templates', {
                        params: {
                            query: {
                                account_id: accountId!,
                                status: 'APPROVED',
                            },
                        },
                    }),
                )
            ).data,
    });
}

export function useOffers(enabled: boolean) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: qk.offers(ws.id),
        enabled,
        staleTime: 60_000,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/offers', {
                        params: { query: { status: 'active' } },
                    }),
                )
            ).data,
    });
}

export function useContact(id: string | undefined) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: qk.contact(ws.id, id ?? '-'),
        enabled: Boolean(id),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/contacts/{contactId}', {
                        params: { path: { contactId: id! } },
                    }),
                )
            ).data,
    });
}

export type ConversationAction =
    | { kind: 'assign'; assigneeId: string | null }
    | { kind: 'close' }
    | { kind: 'reopen' }
    | { kind: 'read' }
    | { kind: 'takeover' }
    /** Departments mode: take a waiting conversation of my department. */
    | { kind: 'take' }
    | {
          kind: 'handoff';
          to: 'ai' | 'human';
          assigneeId?: string | null;
          note?: string;
      };

/**
 * Assign, close, reopen, mark read, take over and hand off. The answer
 * (the changed conversation) is written into the caches at once; lists
 * are re-read in the background because filters may no longer match.
 */
export function useConversationAction(id: string) {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (a: ConversationAction): Promise<Conversation> => {
            const path = { params: { path: { conversationId: id } } };
            switch (a.kind) {
                case 'assign':
                    return (
                        await unwrap(
                            api.PUT(
                                '/conversations/{conversationId}/assignment',
                                {
                                    ...path,
                                    body: { assignee_id: a.assigneeId },
                                },
                            ),
                        )
                    ).data;
                case 'take':
                    return (
                        await unwrap(
                            api.POST(
                                '/conversations/{conversationId}/take',
                                path,
                            ),
                        )
                    ).data;
                case 'close': {
                    const closed = (
                        await unwrap(
                            api.POST(
                                '/conversations/{conversationId}/close',
                                path,
                            ),
                        )
                    ).data;
                    void noteMoment('closed');
                    return closed;
                }
                case 'reopen':
                    return (
                        await unwrap(
                            api.POST(
                                '/conversations/{conversationId}/reopen',
                                path,
                            ),
                        )
                    ).data;
                case 'read':
                    return (
                        await unwrap(
                            api.POST(
                                '/conversations/{conversationId}/read',
                                path,
                            ),
                        )
                    ).data;
                case 'takeover':
                    return (
                        await unwrap(
                            api.POST(
                                '/conversations/{conversationId}/takeover',
                                path,
                            ),
                        )
                    ).data;
                case 'handoff':
                    return (
                        await unwrap(
                            api.POST(
                                '/conversations/{conversationId}/handoff',
                                {
                                    ...path,
                                    body: {
                                        to: a.to,
                                        ...(a.to === 'human'
                                            ? {
                                                  assignee_id:
                                                      a.assigneeId ?? null,
                                              }
                                            : { mode: 'auto_reply' as const }),
                                        ...(a.note?.trim()
                                            ? { note: a.note.trim() }
                                            : {}),
                                    },
                                },
                            ),
                        )
                    ).data;
            }
        },
        onSuccess: (c) => {
            applyConversation(queryClient, ws.id, c);
            void queryClient.invalidateQueries({
                queryKey: qk.conversations(ws.id),
            });
            void queryClient.invalidateQueries({
                queryKey: qk.events(ws.id, id),
            });
        },
    });
}

/**
 * Tells the customer the agent is typing: at most one request per 20
 * seconds (WhatsApp shows it for 25), fire-and-forget; failures are ignored.
 */
export function useTypingSignal(id: string) {
    const { api } = useApi();
    const last = useRef(0);
    return useCallback(() => {
        if (Date.now() - last.current < 20_000) return;
        last.current = Date.now();
        api.POST('/conversations/{conversationId}/typing', {
            params: { path: { conversationId: id } },
        }).catch(() => undefined);
    }, [api, id]);
}

export function useCreateNote(id: string) {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (body: string) =>
            (
                await unwrap(
                    api.POST('/conversations/{conversationId}/notes', {
                        params: { path: { conversationId: id } },
                        body: { body, for_ai: false },
                    }),
                )
            ).data,
        onSuccess: (note) => {
            queryClient.setQueryData<Schemas['ConversationNote'][]>(
                qk.notes(ws.id, id),
                (list) => [
                    ...(list ?? []).filter((n) => n.id !== note.id),
                    note,
                ],
            );
        },
    });
}

/**
 * Reacts to a message of the conversation (POST
 * /conversations/{id}/messages, type reaction: a free-form message, so
 * only while the window is open). An empty emoji removes the reaction.
 * The bubble changes at once; a failure puts the previous reactions back,
 * and realtime's `message.updated` (changed: reactions) refreshes the
 * thread with what the API stored.
 */
export function useSendReaction(conversationId: string) {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    const key = qk.messages(ws.id, conversationId);
    type Pages = InfiniteData<Page<Schemas['InboxMessage']>>;
    return useMutation({
        mutationFn: async (r: {
            messageId: string;
            emoji: string;
            by: Schemas['MessageReaction']['by'];
        }) =>
            (
                await unwrap(
                    api.POST('/conversations/{conversationId}/messages', {
                        params: {
                            path: { conversationId },
                            header: {
                                'Idempotency-Key': `mob_react_${r.messageId}_${Date.now()}`,
                            },
                        },
                        body: {
                            type: 'reaction',
                            reaction: {
                                message_id: r.messageId,
                                emoji: r.emoji,
                            },
                        },
                    }),
                )
            ).data,
        onMutate: async (r) => {
            await queryClient.cancelQueries({ queryKey: key });
            const before = queryClient.getQueryData<Pages>(key);
            if (before)
                queryClient.setQueryData<Pages>(key, {
                    ...before,
                    pages: reactInPages(
                        before.pages,
                        r.messageId,
                        r.emoji,
                        r.by,
                        new Date().toISOString(),
                    ),
                });
            return { before };
        },
        onError: (_err, _r, ctx) => {
            if (ctx?.before) queryClient.setQueryData(key, ctx.before);
        },
        onSettled: () => {
            void queryClient.invalidateQueries({ queryKey: key });
        },
    });
}

/** Says whether a message is an automatic reply (`inbox.autoReply`). */
export function useSetAutoReply(conversationId: string) {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (r: { messageId: string; automatic: boolean }) =>
            (
                await unwrap(
                    api.PUT(
                        '/conversations/{conversationId}/messages/{messageId}/auto-reply',
                        {
                            params: {
                                path: {
                                    conversationId,
                                    messageId: r.messageId,
                                },
                            },
                            body: { automatic: r.automatic },
                        },
                    ),
                )
            ).data,
        // The same text of the person follows, and so do the counts.
        onSettled: () => {
            void queryClient.invalidateQueries({
                queryKey: qk.messages(ws.id, conversationId),
            });
            void queryClient.invalidateQueries({
                queryKey: qk.conversation(ws.id, conversationId),
            });
            void queryClient.invalidateQueries({
                queryKey: qk.conversations(ws.id),
            });
        },
    });
}

/** Labels are the contact's tags (replaces the whole set). */
export function useSetContactTags(contactId: string | undefined) {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (tagIds: string[]) =>
            (
                await unwrap(
                    api.PATCH('/contacts/{contactId}', {
                        params: { path: { contactId: contactId! } },
                        // The generated type of UpdateContactRequest
                        // (ContactFields & Record<string, never>) rejects
                        // every field; the API accepts ContactFields.
                        body: { tags: tagIds } as never,
                    }),
                )
            ).data,
        onSuccess: (contact) => {
            queryClient.setQueryData(qk.contact(ws.id, contact.id), contact);
            void queryClient.invalidateQueries({ queryKey: qk.tags(ws.id) });
            void queryClient.invalidateQueries({
                queryKey: ['ws', ws.id, 'tag-contacts'],
            });
        },
    });
}
