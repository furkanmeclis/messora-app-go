import {
    useMutation,
    useQuery,
    useQueryClient,
    type InfiniteData,
} from '@tanstack/react-query';

import { ApiError, unwrap, unwrapEmpty, type Schemas } from '@/api/client';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';
import { fold } from '@/i18n/text';

import { campaignKeys } from './api';
import type { Campaign } from './model';

export type CampaignLabel = Schemas['CampaignLabel'];
export type CampaignLabelRef = Schemas['CampaignLabelRef'];
export type LabelInput = Schemas['CreateCampaignLabelRequest'];

/** The API's limits. */
export const MAX_CAMPAIGN_LABELS = 20;
export const LABEL_NAME_MAX = 60;
export const LABEL_GROUP_MAX = 40;

/** Colours of labels made by typing a name: each one another colour. */
const NEXT_COLORS = [
    'blue',
    'orange',
    'green',
    'violet',
    'pink',
    'teal',
    'amber',
    'red',
    'indigo',
    'cyan',
    'yellow',
];

export const nextColor = (made: number): string =>
    NEXT_COLORS[made % NEXT_COLORS.length]!;

/** Labels by group, the ones without a group last. */
export function byGroup<L extends { name: string; group: string }>(
    labels: readonly L[],
): { group: string; labels: L[] }[] {
    const out = new Map<string, L[]>();
    for (const l of labels) out.set(l.group, [...(out.get(l.group) ?? []), l]);
    return [...out]
        .sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)))
        .map(([group, ls]) => ({
            group,
            labels: ls.sort((a, b) => a.name.localeCompare(b.name)),
        }));
}

/** A name as the API stores it. */
export const cleanName = (s: string) => s.trim().replace(/\s+/g, ' ');

export const sameLabel = (a: string, b: string) =>
    fold(cleanName(a)) === fold(cleanName(b));

const labelsKey = (ws: string) => wsKey(ws, 'campaigns', 'labels');

/**
 * The workspace's campaign labels. `supported` is false on a server that is
 * older than labels (it answers 404): everything about them stays away then.
 */
export function useCampaignLabels(enabled = true) {
    const { api, ws } = useApi();
    const q = useQuery({
        queryKey: labelsKey(ws.id),
        enabled,
        staleTime: 60_000,
        queryFn: async () => (await unwrap(api.GET('/campaign-labels'))).data,
    });
    return {
        labels: q.data ?? [],
        loaded: Boolean(q.data),
        supported: Boolean(q.data),
        /** The server answered that it has no labels. */
        missing: q.error instanceof ApiError && q.error.status === 404,
        error: q.error,
        isPending: q.isPending,
        refetch: q.refetch,
    };
}

/** Creates a label (without `id`) or changes one. */
export function useSaveLabel() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async ({ id, body }: { id?: string; body: LabelInput }) =>
            (
                await unwrap(
                    id
                        ? api.PATCH('/campaign-labels/{campaignLabelId}', {
                              params: { path: { campaignLabelId: id } },
                              body,
                          })
                        : api.POST('/campaign-labels', { body }),
                )
            ).data,
        onSuccess: (saved, { id }) => {
            // At once in the picker that made it.
            qc.setQueryData<CampaignLabel[]>(labelsKey(ws.id), (old) =>
                old?.some((l) => l.id === saved.id)
                    ? old.map((l) => (l.id === saved.id ? saved : l))
                    : [...(old ?? []), saved],
            );
            void qc.invalidateQueries({
                queryKey: id ? campaignKeys.all(ws.id) : labelsKey(ws.id),
            });
        },
    });
}

/** Deletes a label, or moves its campaigns to another one first (`into`). */
export function useRemoveLabel() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async ({ id, into }: { id: string; into?: string }) => {
            const params = { path: { campaignLabelId: id } };
            if (into)
                await unwrap(
                    api.POST('/campaign-labels/{campaignLabelId}/merge', {
                        params,
                        body: { into_label_id: into },
                    }),
                );
            else
                await unwrapEmpty(
                    api.DELETE('/campaign-labels/{campaignLabelId}', {
                        params,
                    }),
                );
        },
        onSuccess: () =>
            void qc.invalidateQueries({ queryKey: campaignKeys.all(ws.id) }),
    });
}

/** Replaces one campaign's labels. */
export function useSetCampaignLabels(campaignId: string) {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (ids: string[]) =>
            (
                await unwrap(
                    api.PUT('/campaigns/{campaignId}/labels', {
                        params: { path: { campaignId } },
                        body: { label_ids: ids },
                    }),
                )
            ).data,
        onSuccess: (c) => {
            const patch = (old: Campaign) =>
                old.id === c.id ? { ...old, labels: c.labels } : old;
            qc.setQueryData<Campaign>(
                campaignKeys.one(ws.id, c.id),
                (old) => old && patch(old),
            );
            qc.setQueriesData<InfiniteData<Schemas['CampaignListResponse']>>(
                { queryKey: wsKey(ws.id, 'campaigns', 'list') },
                (old) =>
                    old && {
                        ...old,
                        pages: old.pages.map((p) => ({
                            ...p,
                            data: p.data.map(patch),
                        })),
                    },
            );
            void qc.invalidateQueries({ queryKey: campaignKeys.all(ws.id) });
        },
    });
}

/** Adds labels to several campaigns, or takes them off. */
export function useAssignLabels() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (body: Schemas['AssignCampaignLabelsRequest']) =>
            (await unwrap(api.POST('/campaign-labels/assign', { body }))).data,
        onSuccess: () =>
            void qc.invalidateQueries({ queryKey: campaignKeys.all(ws.id) }),
    });
}
