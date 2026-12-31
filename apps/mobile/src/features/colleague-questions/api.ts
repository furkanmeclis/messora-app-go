import {
    useMutation,
    useQuery,
    useQueryClient,
    type QueryClient,
} from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';

import { unwrap } from '@/api/client';
import { qk } from '@/api/keys';
import { useApi } from '@/api/use-api';
import { debounce } from '@/features/inbox/live';
import {
    RESYNCED,
    useRealtimeEvents,
    useRealtimeState,
} from '@/realtime/realtime';

import { forMe, unread, type ColleagueQuestion } from './logic';

const reread = (client: QueryClient, ws: string) =>
    client.invalidateQueries({ queryKey: qk.colleagueQuestions(ws) });

/**
 * What waits for the member and what they asked; with a chat, all they asked
 * there. A server from before these questions answers 404: then there are
 * none, and nothing shows.
 */
export function useColleagueQuestions(thread?: string) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: [...qk.colleagueQuestions(ws.id), thread ?? 'all'],
        retry: false,
        queryFn: async (): Promise<ColleagueQuestion[]> => {
            const r = await api.GET('/colleague-questions', {
                params: { query: thread ? { thread_id: thread } : {} },
            });
            if (r.response.status === 404) return [];
            return (await unwrap(Promise.resolve(r))).data;
        },
    });
}

/** The badge of Ora's tab: questions to answer and answers to read. */
export function useColleagueCount() {
    const list = useColleagueQuestions().data ?? [];
    return forMe(list).length + unread(list).length;
}

/** Reads the questions again when one changes and after a reconnect. */
export function useColleagueQuestionsLive() {
    const { ws } = useApi();
    const client = useQueryClient();
    const soon = useMemo(
        () => debounce(() => void reread(client, ws.id), 200),
        [client, ws.id],
    );
    useEffect(() => () => soon.cancel(), [soon]);
    const connected = useRealtimeState() === 'connected';
    useEffect(() => {
        if (connected) soon();
    }, [connected, soon]);
    useRealtimeEvents((_channel, e) => {
        if (e.type === RESYNCED || e.type === 'colleague_question.updated')
            soon();
    });
}

export type Change =
    | { do: 'answer'; text: string }
    | { do: 'unknown'; suggested?: string }
    | { do: 'withdraw' | 'forward' };

/** Everything the two do with a question. */
export function useChangeColleagueQuestion(id: string) {
    const { api, ws } = useApi();
    const client = useQueryClient();
    const at = { params: { path: { colleagueQuestionId: id } } };
    return useMutation({
        mutationFn: async (c: Change): Promise<ColleagueQuestion> => {
            switch (c.do) {
                case 'answer':
                    return (
                        await unwrap(
                            api.POST(
                                '/colleague-questions/{colleagueQuestionId}/answer',
                                { ...at, body: { text: c.text } },
                            ),
                        )
                    ).data;
                case 'unknown':
                    return (
                        await unwrap(
                            api.POST(
                                '/colleague-questions/{colleagueQuestionId}/unknown',
                                { ...at, body: { suggested_id: c.suggested } },
                            ),
                        )
                    ).data;
                case 'withdraw':
                    return (
                        await unwrap(
                            api.POST(
                                '/colleague-questions/{colleagueQuestionId}/withdraw',
                                at,
                            ),
                        )
                    ).data;
                case 'forward':
                    return (
                        await unwrap(
                            api.POST(
                                '/colleague-questions/{colleagueQuestionId}/forward',
                                at,
                            ),
                        )
                    ).data;
            }
        },
        // Also after a failure: it may be withdrawn or over. Not waited for:
        // the card goes with the new list.
        onSettled: () => {
            void reread(client, ws.id);
        },
    });
}

/** Whom the member may name instead. */
export function useColleagues(enabled: boolean) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: [...qk.colleagueQuestions(ws.id), 'people'],
        enabled,
        queryFn: async () => (await unwrap(api.GET('/colleagues'))).data,
    });
}

/** The asker read how the questions of a chat ended. */
export function useSeeColleagueQuestions() {
    const { api, ws } = useApi();
    const client = useQueryClient();
    return useMutation({
        mutationFn: async (thread: string) => {
            await unwrap(
                api.POST('/colleague-questions/seen', {
                    body: { thread_id: thread },
                }),
            );
        },
        onSuccess: () => {
            void reread(client, ws.id);
        },
    });
}

/** Whether colleagues may ask; no data on a server from before this. */
export function useTakesQuestions() {
    const { api, ws } = useApi();
    const client = useQueryClient();
    const key = [...qk.colleagueQuestions(ws.id), 'settings'];
    const setting = useQuery({
        queryKey: key,
        retry: false,
        queryFn: async () =>
            (await unwrap(api.GET('/colleague-questions/settings'))).data,
    });
    const change = useMutation({
        mutationFn: async (takes_questions: boolean) =>
            (
                await unwrap(
                    api.PUT('/colleague-questions/settings', {
                        body: { takes_questions },
                    }),
                )
            ).data,
        onSuccess: (data) => client.setQueryData(key, data),
    });
    return { setting, change };
}
