import {
    useMutation,
    useQuery,
    useQueryClient,
    type QueryClient,
} from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';

import { unwrap, type Schemas } from '@/api/client';
import { qk } from '@/api/keys';
import { useApi, useCan } from '@/api/use-api';
import { debounce } from '@/features/inbox/live';
import {
    RESYNCED,
    useRealtimeEvents,
    useRealtimeState,
} from '@/realtime/realtime';

import { changesQuestions, type TeamQuestion } from './logic';

/**
 * The questions the AI asks the team now. A server from before them answers
 * 404: then there are none, and nothing shows.
 */
export function useTeamQuestions() {
    const { api, ws } = useApi();
    const can = useCan()('conversations.reply');
    return useQuery({
        queryKey: qk.teamQuestions(ws.id),
        enabled: can,
        retry: false,
        queryFn: async () => {
            const r = await api.GET('/team-questions');
            if (r.response.status === 404) return [];
            return (await unwrap(Promise.resolve(r))).data;
        },
    });
}

export const useQuestionCount = () => useTeamQuestions().data?.length ?? 0;

const reread = (client: QueryClient, ws: string) =>
    client.invalidateQueries({ queryKey: qk.teamQuestions(ws) });

/** Reads the questions again when one changes and after a reconnect. */
export function useTeamQuestionsLive(any: boolean) {
    const { ws } = useApi();
    const client = useQueryClient();
    const soon = useMemo(
        () => debounce(() => void reread(client, ws.id), 300),
        [client, ws.id],
    );
    useEffect(() => () => soon.cancel(), [soon]);
    const connected = useRealtimeState() === 'connected';
    useEffect(() => {
        if (connected) soon();
    }, [connected, soon]);
    useRealtimeEvents((_channel, e) => {
        const other =
            e.type === 'message.created' || e.type === 'notification.read';
        if (e.type === RESYNCED || (changesQuestions(e) && (any || !other)))
            soon();
    });
}

export type Change =
    | { do: 'claim' | 'extend' | 'release' }
    | { do: 'takeover'; research: boolean }
    | { do: 'answer'; text: string; seen: string };

/** Everything a member does with a question. */
export function useChangeTeamQuestion(id: string) {
    const { api, ws } = useApi();
    const client = useQueryClient();
    return useMutation({
        mutationFn: async (c: Change): Promise<TeamQuestion> => {
            const params = { params: { path: { teamQuestionId: id } } };
            switch (c.do) {
                case 'claim':
                    return (
                        await unwrap(
                            api.POST(
                                '/team-questions/{teamQuestionId}/claim',
                                params,
                            ),
                        )
                    ).data;
                case 'extend':
                    return (
                        await unwrap(
                            api.POST(
                                '/team-questions/{teamQuestionId}/extend',
                                params,
                            ),
                        )
                    ).data;
                case 'release':
                    return (
                        await unwrap(
                            api.POST(
                                '/team-questions/{teamQuestionId}/release',
                                params,
                            ),
                        )
                    ).data;
                case 'takeover':
                    return (
                        await unwrap(
                            api.POST(
                                '/team-questions/{teamQuestionId}/takeover',
                                { ...params, body: { research: c.research } },
                            ),
                        )
                    ).data;
                case 'answer':
                    return (
                        await unwrap(
                            api.POST(
                                '/team-questions/{teamQuestionId}/answer',
                                {
                                    ...params,
                                    body: {
                                        text: c.text,
                                        seen_message_id: c.seen,
                                    },
                                },
                            ),
                        )
                    ).data;
            }
        },
        // Also after a failure: a colleague may have been faster. Not waited
        // for: a settled question's card goes with the new list.
        onSettled: () => {
            void reread(client, ws.id);
        },
    });
}

/** One question, also a settled one (who answered). */
export function useReadTeamQuestion() {
    const { api } = useApi();
    return async (id: string) =>
        (
            await unwrap(
                api.GET('/team-questions/{teamQuestionId}', {
                    params: { path: { teamQuestionId: id } },
                }),
            )
        ).data;
}

/** Other customers who asked the same. */
export function useSameQuestions(id: string) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: [...qk.teamQuestions(ws.id), id, 'same'],
        retry: false,
        staleTime: Infinity,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/team-questions/{teamQuestionId}/same', {
                        params: { path: { teamQuestionId: id } },
                    }),
                )
            ).data,
    });
}

export function useAnswerSame(id: string) {
    const { api } = useApi();
    return useMutation({
        mutationFn: async (body: Schemas['AnswerSameQuestionsRequest']) =>
            (
                await unwrap(
                    api.POST('/team-questions/{teamQuestionId}/same', {
                        params: { path: { teamQuestionId: id } },
                        body,
                    }),
                )
            ).data,
    });
}
