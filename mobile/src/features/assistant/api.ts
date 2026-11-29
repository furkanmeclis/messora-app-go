import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { unwrap, unwrapEmpty } from '@/api/client';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';

import type { AssistantThread } from './logic';

export const assistantKeys = {
    info: (ws: string) => wsKey(ws, 'assistant', 'info'),
    threads: (ws: string) => wsKey(ws, 'assistant', 'threads'),
    thread: (ws: string, id: string) => wsKey(ws, 'assistant', 'thread', id),
};

/** Whether the assistant can answer, with which model and tools. */
export function useAssistantInfo() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: assistantKeys.info(ws.id),
        staleTime: 60_000,
        meta: { persist: false },
        queryFn: async () => (await unwrap(api.GET('/assistant/info'))).data,
    });
}

/** The member's chats, most recently used first. */
export function useAssistantThreads(enabled = true) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: assistantKeys.threads(ws.id),
        enabled,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/assistant/threads', {
                        params: { query: { limit: 100 } },
                    }),
                )
            ).data,
    });
}

/** A chat with its messages (the newest 200). */
export function useAssistantThread(id: string | undefined) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: assistantKeys.thread(ws.id, id ?? '-'),
        enabled: Boolean(id),
        meta: { persist: false },
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/assistant/threads/{threadId}', {
                        params: { path: { threadId: id! } },
                    }),
                )
            ).data,
    });
}

export function useCreateThread() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (title?: string) =>
            (
                await unwrap(
                    api.POST('/assistant/threads', {
                        body: title ? { title } : {},
                    }),
                )
            ).data,
        onSuccess: (th) =>
            qc.setQueryData<AssistantThread[]>(
                assistantKeys.threads(ws.id),
                (list) => [th, ...(list ?? []).filter((x) => x.id !== th.id)],
            ),
    });
}

export function useRenameThread() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (a: { id: string; title: string }) =>
            (
                await unwrap(
                    api.PATCH('/assistant/threads/{threadId}', {
                        params: { path: { threadId: a.id } },
                        body: { title: a.title },
                    }),
                )
            ).data,
        onSuccess: (th) =>
            qc.setQueryData<AssistantThread[]>(
                assistantKeys.threads(ws.id),
                (list) => list?.map((x) => (x.id === th.id ? th : x)),
            ),
    });
}

export function useDeleteThread() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (id: string) =>
            unwrapEmpty(
                api.DELETE('/assistant/threads/{threadId}', {
                    params: { path: { threadId: id } },
                }),
            ),
        onSuccess: (_, id) => {
            qc.setQueryData<AssistantThread[]>(
                assistantKeys.threads(ws.id),
                (list) => list?.filter((x) => x.id !== id),
            );
            qc.removeQueries({ queryKey: assistantKeys.thread(ws.id, id) });
        },
    });
}
