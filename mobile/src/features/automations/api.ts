import {
    useInfiniteQuery,
    useMutation,
    useQuery,
    useQueryClient,
    type QueryClient,
} from '@tanstack/react-query';

import { unwrap, unwrapEmpty, type Schemas } from '@/api/client';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';

export type Automation = Schemas['Automation'];
export type AutomationRun = Schemas['AutomationRun'];
export type AutomationPreset = Schemas['AutomationPreset'];

export const automationKeys = {
    all: (ws: string) => wsKey(ws, 'automations'),
    list: (ws: string) => wsKey(ws, 'automations', 'list'),
    one: (ws: string, id: string) => wsKey(ws, 'automations', 'one', id),
    runs: (ws: string, id: string, failed: boolean) =>
        wsKey(ws, 'automations', 'runs', id, failed ? 'failed' : 'all'),
    run: (ws: string, id: string) => wsKey(ws, 'automations', 'run', id),
    presets: (ws: string) => wsKey(ws, 'automations', 'presets'),
};

export const RUNS_PAGE = 30;

export function useAutomations() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: automationKeys.list(ws.id),
        queryFn: async () => (await unwrap(api.GET('/automations'))).data,
    });
}

function fromList(qc: QueryClient, ws: string, id: string | undefined) {
    if (!id) return undefined;
    return qc
        .getQueryData<Automation[]>(automationKeys.list(ws))
        ?.find((a) => a.id === id);
}

export function useAutomation(id: string | undefined) {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useQuery({
        queryKey: automationKeys.one(ws.id, id ?? '-'),
        enabled: Boolean(id),
        placeholderData: () => fromList(qc, ws.id, id),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/automations/{automationId}', {
                        params: { path: { automationId: id! } },
                    }),
                )
            ).data,
    });
}

/** The body that turns an automation on or off (as the panel sends it). */
export function activeBody(
    active: boolean,
): Schemas['UpdateAutomationRequest'] {
    return { active };
}

/** An automation with open setup items cannot be enabled. */
export function canEnable(a: Pick<Automation, 'setup'>): boolean {
    return a.setup.length === 0;
}

/**
 * Turns an automation on or off. The list and the detail update at once
 * and roll back when the API refuses (open setup, plan read-only).
 */
export function useSetActive() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async ({ id, active }: { id: string; active: boolean }) =>
            (
                await unwrap(
                    api.PATCH('/automations/{automationId}', {
                        params: { path: { automationId: id } },
                        body: activeBody(active),
                    }),
                )
            ).data,
        onMutate: async ({ id, active }) => {
            await qc.cancelQueries({ queryKey: automationKeys.all(ws.id) });
            const list = qc.getQueryData<Automation[]>(
                automationKeys.list(ws.id),
            );
            const one = qc.getQueryData<Automation>(
                automationKeys.one(ws.id, id),
            );
            qc.setQueryData<Automation[]>(automationKeys.list(ws.id), (l) =>
                l?.map((a) => (a.id === id ? { ...a, active } : a)),
            );
            if (one)
                qc.setQueryData(automationKeys.one(ws.id, id), {
                    ...one,
                    active,
                });
            return { list, one };
        },
        onError: (_e, { id }, ctx) => {
            if (ctx?.list)
                qc.setQueryData(automationKeys.list(ws.id), ctx.list);
            if (ctx?.one)
                qc.setQueryData(automationKeys.one(ws.id, id), ctx.one);
        },
        onSettled: () =>
            qc.invalidateQueries({ queryKey: automationKeys.all(ws.id) }),
    });
}

export function useDeleteAutomation() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (id: string) =>
            unwrapEmpty(
                api.DELETE('/automations/{automationId}', {
                    params: { path: { automationId: id } },
                }),
            ),
        onSuccess: () =>
            qc.invalidateQueries({ queryKey: automationKeys.all(ws.id) }),
    });
}

/**
 * An automation's runs, newest first, page by page. `failed` keeps only
 * failed runs (the API lists every status; pages are filtered here).
 */
export function useAutomationRuns(id: string, failed = false) {
    const { api, ws } = useApi();
    return useInfiniteQuery({
        queryKey: automationKeys.runs(ws.id, id, failed),
        initialPageParam: undefined as string | undefined,
        queryFn: async ({ pageParam }) => {
            const res = await unwrap(
                api.GET('/automations/{automationId}/runs', {
                    params: {
                        path: { automationId: id },
                        query: { cursor: pageParam, limit: RUNS_PAGE },
                    },
                }),
            );
            return {
                data: failed
                    ? res.data.filter((r) => r.status === 'failed')
                    : res.data,
                next: res.meta.next_cursor || undefined,
            };
        },
        getNextPageParam: (last) => last.next,
    });
}

export function useAutomationRun(id: string | undefined) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: automationKeys.run(ws.id, id ?? '-'),
        enabled: Boolean(id),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/automation-runs/{runId}', {
                        params: { path: { runId: id! } },
                    }),
                )
            ).data,
    });
}

export function usePresets(enabled = true) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: automationKeys.presets(ws.id),
        enabled,
        staleTime: 30 * 60_000,
        queryFn: async () =>
            (await unwrap(api.GET('/automations/presets'))).data,
    });
}

/** Installs a preset as a new, disabled automation. */
export function useInstallPreset() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async ({ key, lang }: { key: string; lang: 'tr' | 'en' }) =>
            (
                await unwrap(
                    api.POST('/automations/presets/{presetKey}/install', {
                        params: { path: { presetKey: key }, query: { lang } },
                    }),
                )
            ).data,
        onSuccess: () =>
            qc.invalidateQueries({ queryKey: automationKeys.all(ws.id) }),
    });
}

/** Status → badge tone of a run. */
export function runTone(
    s: AutomationRun['status'],
): 'success' | 'danger' | 'warning' | 'neutral' | 'primary' {
    switch (s) {
        case 'completed':
            return 'success';
        case 'failed':
            return 'danger';
        case 'waiting':
            return 'warning';
        case 'running':
        case 'queued':
            return 'primary';
        default:
            return 'neutral';
    }
}
