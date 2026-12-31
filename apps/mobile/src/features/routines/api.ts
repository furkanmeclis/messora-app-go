import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { unwrap, unwrapEmpty, type Schemas } from '@/api/client';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';
import { agentKeys } from '@/features/agents/api';

import { inWork } from './logic';

export const routineKeys = {
    all: (ws: string) => wsKey(ws, 'routines'),
    list: (ws: string) => wsKey(ws, 'routines', 'list'),
    options: (ws: string) => wsKey(ws, 'routines', 'options'),
    runs: (ws: string, id: string) => wsKey(ws, 'routines', 'runs', id),
    run: (ws: string, id: string) => wsKey(ws, 'routines', 'run', id),
    personal: (ws: string) => wsKey(ws, 'assistant-personal'),
    suggestions: (ws: string) => wsKey(ws, 'ai-profile-suggestions'),
};

/** While a run is going on its end is asked for. */
const POLL_MS = 4000;

/**
 * Which routines the member may have. A server from before them answers 404:
 * null, and nothing of them shows.
 */
export function useRoutineOptions(enabled = true) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: routineKeys.options(ws.id),
        enabled,
        retry: false,
        staleTime: 5 * 60_000,
        meta: { persist: false },
        queryFn: async () => {
            const r = await api.GET('/assistant/routines/options');
            if (r.response.status === 404) return null;
            return (await unwrap(Promise.resolve(r))).data;
        },
    });
}

export function useRoutines() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: routineKeys.list(ws.id),
        meta: { persist: false },
        queryFn: async () =>
            (await unwrap(api.GET('/assistant/routines'))).data,
        refetchInterval: (q) =>
            q.state.data?.some((r) => inWork(r.last_run)) ? POLL_MS : false,
    });
}

export function useRuns(id: string) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: routineKeys.runs(ws.id, id),
        meta: { persist: false },
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/assistant/routines/{routineId}/runs', {
                        params: { path: { routineId: id } },
                    }),
                )
            ).data,
        refetchInterval: (q) => (q.state.data?.some(inWork) ? POLL_MS : false),
    });
}

export function useRun(id: string) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: routineKeys.run(ws.id, id),
        retry: false,
        meta: { persist: false },
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/assistant/routine-runs/{routineRunId}', {
                        params: { path: { routineRunId: id } },
                    }),
                )
            ).data,
        refetchInterval: (q) => (inWork(q.state.data) ? POLL_MS : false),
    });
}

export type RoutineChange =
    | { do: 'add'; body: Schemas['AssistantRoutineInput'] }
    | { do: 'change'; id: string; body: Schemas['AssistantRoutinePatch'] }
    | { do: 'run'; id: string }
    | { do: 'remove'; id: string };

/** Everything a member does with a routine. */
export function useChangeRoutine() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (c: RoutineChange): Promise<void> => {
            if (c.do === 'add') {
                await unwrap(api.POST('/assistant/routines', { body: c.body }));
                return;
            }
            const params = { path: { routineId: c.id } };
            if (c.do === 'change')
                await unwrap(
                    api.PATCH('/assistant/routines/{routineId}', {
                        params,
                        body: c.body,
                    }),
                );
            else if (c.do === 'run')
                await unwrap(
                    api.POST('/assistant/routines/{routineId}/runs', {
                        params,
                    }),
                );
            else
                await unwrapEmpty(
                    api.DELETE('/assistant/routines/{routineId}', { params }),
                );
        },
        // Also after a failure: it may have changed on the web. A routine
        // that is gone is not asked for again.
        onSettled: (_r, _e, c) => {
            if (c.do === 'remove')
                qc.removeQueries({ queryKey: routineKeys.runs(ws.id, c.id) });
            void qc.invalidateQueries({ queryKey: routineKeys.all(ws.id) });
        },
    });
}

// ── The member's memory and greeting ───────────────────────────────────────

export function usePersonal() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: routineKeys.personal(ws.id),
        // The member's own: never on the phone's disk.
        meta: { persist: false },
        queryFn: async () =>
            (await unwrap(api.GET('/assistant/personal'))).data,
    });
}

export type PersonalChange =
    | { do: 'set'; body: Schemas['AssistantPersonalInput'] }
    | { do: 'add'; text: string }
    | { do: 'edit'; id: string; text: string }
    | { do: 'forget'; id: string }
    | { do: 'clear' };

export function useChangePersonal() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (c: PersonalChange): Promise<void> => {
            switch (c.do) {
                case 'set':
                    await unwrap(
                        api.PUT('/assistant/personal', { body: c.body }),
                    );
                    return;
                case 'add':
                    await unwrap(
                        api.POST('/assistant/memories', {
                            body: { text: c.text },
                        }),
                    );
                    return;
                case 'edit':
                    await unwrap(
                        api.PATCH('/assistant/memories/{memoryId}', {
                            params: { path: { memoryId: c.id } },
                            body: { text: c.text },
                        }),
                    );
                    return;
                case 'forget':
                    await unwrapEmpty(
                        api.DELETE('/assistant/memories/{memoryId}', {
                            params: { path: { memoryId: c.id } },
                        }),
                    );
                    return;
                case 'clear':
                    await unwrapEmpty(api.DELETE('/assistant/memories'));
            }
        },
        onSettled: () =>
            qc.invalidateQueries({ queryKey: routineKeys.personal(ws.id) }),
    });
}

/** What is open after a break; nothing from an older server or offline. */
export function useGreet() {
    const { api } = useApi();
    return async (): Promise<Schemas['AssistantGreetingItem'][]> => {
        try {
            return (await unwrap(api.POST('/assistant/greeting'))).data.items;
        } catch {
            return [];
        }
    };
}

// ── Suggestions for the AI profiles ────────────────────────────────────────

export function useSuggestions() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: routineKeys.suggestions(ws.id),
        meta: { persist: false },
        queryFn: async () =>
            (await unwrap(api.GET('/ai/profile-suggestions'))).data,
    });
}

export type SuggestionChange =
    | { do: 'apply'; id: string; current: string; text: string }
    | { do: 'dismiss'; id: string }
    | { do: 'undo'; id: string };

export function useDecideSuggestion() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (c: SuggestionChange) => {
            const params = { path: { suggestionId: c.id } };
            if (c.do === 'apply')
                return (
                    await unwrap(
                        api.POST(
                            '/ai/profile-suggestions/{suggestionId}/apply',
                            {
                                params,
                                body: {
                                    current_text: c.current,
                                    new_text: c.text,
                                },
                            },
                        ),
                    )
                ).data;
            if (c.do === 'dismiss')
                return (
                    await unwrap(
                        api.POST(
                            '/ai/profile-suggestions/{suggestionId}/dismiss',
                            { params },
                        ),
                    )
                ).data;
            return (
                await unwrap(
                    api.POST('/ai/profile-suggestions/{suggestionId}/undo', {
                        params,
                    }),
                )
            ).data;
        },
        onSettled: () => {
            void qc.invalidateQueries({
                queryKey: routineKeys.suggestions(ws.id),
            });
            void qc.invalidateQueries({ queryKey: agentKeys.all(ws.id) });
        },
    });
}
