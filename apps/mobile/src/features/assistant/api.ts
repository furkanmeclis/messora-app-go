import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { unwrap, unwrapEmpty, type ApiClient } from '@/api/client';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';

import { fileWorking, type AssistantFile, type AssistantThread } from './logic';
import { readWaiting } from './newer';

export const assistantKeys = {
    info: (ws: string) => wsKey(ws, 'assistant', 'info'),
    waiting: (ws: string) => wsKey(ws, 'assistant', 'waiting'),
    threads: (ws: string) => wsKey(ws, 'assistant', 'threads'),
    thread: (ws: string, id: string) => wsKey(ws, 'assistant', 'thread', id),
    file: (ws: string, id: string) => wsKey(ws, 'assistant', 'file', id),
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

/** What waits for the member; empty on a server that does not say. */
export function useWaiting(enabled: boolean) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: assistantKeys.waiting(ws.id),
        enabled,
        retry: false,
        meta: { persist: false },
        queryFn: () => readWaiting(api),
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

/** How a file stands. */
export const getAssistantFile = async (api: ApiClient, id: string) =>
    (
        await unwrap(
            api.GET('/assistant/files/{assistantFileId}', {
                params: { path: { assistantFileId: id } },
            }),
        )
    ).data;

/** A file of a message, followed while the API is at work on it. */
export function useAssistantFile(file: AssistantFile): AssistantFile {
    const { api, ws } = useApi();
    const q = useQuery({
        queryKey: assistantKeys.file(ws.id, file.id),
        enabled: fileWorking(file),
        meta: { persist: false },
        queryFn: () => getAssistantFile(api, file.id),
        refetchInterval: (query) =>
            query.state.data && !fileWorking(query.state.data) ? false : 4000,
    });
    return fileWorking(file) ? (q.data ?? file) : file;
}
