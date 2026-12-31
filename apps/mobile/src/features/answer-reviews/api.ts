import {
    useInfiniteQuery,
    useMutation,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';

import { unwrap, type Schemas } from '@/api/client';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';
import { debounce } from '@/features/inbox/live';

import type { ReviewState } from './logic';

const keys = {
    all: (ws: string) => wsKey(ws, 'answer-reviews'),
    of: (ws: string, what: string) => [...wsKey(ws, 'answer-reviews'), what],
};

/** The switches and what waits; null on a server from before the reviews. */
export function useReviewState() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: keys.of(ws.id, 'state'),
        retry: false,
        queryFn: async (): Promise<ReviewState | null> => {
            const r = await api.GET('/answer-reviews/state');
            if (r.response.status === 404) return null;
            return (await unwrap(Promise.resolve(r))).data;
        },
    });
}

/** The member's own reviews, newest first. */
export function useMyReviews() {
    const { api, ws } = useApi();
    return useInfiniteQuery({
        queryKey: keys.of(ws.id, 'mine'),
        initialPageParam: undefined as string | undefined,
        queryFn: async ({ pageParam }) =>
            unwrap(
                api.GET('/answer-reviews', {
                    params: { query: { cursor: pageParam } },
                }),
            ),
        getNextPageParam: (last) => last.meta.next_cursor || undefined,
    });
}

export function useReviewTopics() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: keys.of(ws.id, 'topics'),
        queryFn: async () =>
            (await unwrap(api.GET('/answer-reviews/topics'))).data,
    });
}

export function useObjections() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: keys.of(ws.id, 'objections'),
        queryFn: async () =>
            (await unwrap(api.GET('/answer-reviews/objections'))).data,
    });
}

/**
 * Notes the reviews that came onto the screen, together. The list keeps its
 * "New" marks until it is read again.
 */
export function useSeen(): (id: string) => void {
    const { api, ws } = useApi();
    const client = useQueryClient();
    const batch = useMemo(() => {
        const waiting = new Set<string>();
        const send = async () => {
            const ids = [...waiting];
            waiting.clear();
            for (let i = 0; i < ids.length; i += 100) {
                try {
                    await unwrap(
                        api.POST('/answer-reviews/seen', {
                            body: { ids: ids.slice(i, i + 100) },
                        }),
                    );
                } catch {
                    return; // they stay new, and are noted the next time
                }
            }
            if (ids.length > 0)
                void client.invalidateQueries({
                    queryKey: keys.of(ws.id, 'state'),
                });
        };
        const soon = debounce(() => void send(), 600);
        return {
            add: (id: string) => {
                waiting.add(id);
                soon();
            },
            /** The screen closes: what waits goes now. */
            end: () => {
                soon.cancel();
                void send();
            },
        };
    }, [api, client, ws.id]);
    useEffect(() => batch.end, [batch]);
    return batch.add;
}

export type ReviewChange =
    | { do: 'object'; reason: string }
    | { do: 'accept' }
    | { do: 'refuse'; note: string };

/** An objection, or the decision about one. */
export function useChangeReview(id: string) {
    const { api, ws } = useApi();
    const client = useQueryClient();
    const params = { path: { answerReviewId: id } };
    return useMutation({
        mutationFn: async (c: ReviewChange) => {
            if (c.do === 'object')
                await unwrap(
                    api.POST('/answer-reviews/{answerReviewId}/objection', {
                        params,
                        body: { reason: c.reason },
                    }),
                );
            else
                await unwrap(
                    api.POST('/answer-reviews/{answerReviewId}/decision', {
                        params,
                        body:
                            c.do === 'accept'
                                ? { accept: true }
                                : { accept: false, note: c.note },
                    }),
                );
        },
        // Also after a failure: somebody may have decided meanwhile.
        onSettled: () => {
            void client.invalidateQueries({ queryKey: keys.all(ws.id) });
        },
    });
}

export function useReviewSettings() {
    const { api, ws } = useApi();
    const client = useQueryClient();
    return useMutation({
        mutationFn: async (body: Schemas['AnswerReviewSettings']) =>
            (await unwrap(api.PUT('/answer-reviews/settings', { body }))).data,
        onSuccess: (data) => {
            client.setQueryData(keys.of(ws.id, 'state'), data);
            void client.invalidateQueries({
                queryKey: keys.of(ws.id, 'topics'),
            });
        },
    });
}

/** Everything kept in the member's own reviews, as text. */
export function useMyData() {
    const { api } = useApi();
    return useMutation({
        mutationFn: async () =>
            JSON.stringify(
                (await unwrap(api.GET('/answer-reviews/export'))).data,
                null,
                2,
            ),
    });
}
