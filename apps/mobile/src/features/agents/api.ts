import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { unwrap, type Schemas } from '@/api/client';
import { qk } from '@/api/keys';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';
import { applyConversation } from '@/features/inbox/api';

export type AIProfile = Schemas['AIProfile'];
export type AIProfileInput = Schemas['AIProfileInput'];
export type ConversationAIMode = Schemas['ConversationAIMode'];

export const agentKeys = {
    all: (ws: string) => wsKey(ws, 'ai-profiles'),
    profile: (ws: string, id: string) => wsKey(ws, 'ai-profiles', id),
};

/**
 * The PUT body for a profile: PUT replaces the whole configuration (left
 * out fields take their defaults), so every field of the stored profile is
 * sent back with the change applied.
 */
export function profileInput(
    p: AIProfile,
    patch: Partial<AIProfileInput> = {},
): AIProfileInput {
    return {
        name: p.name,
        phone_number_id: p.phone_number_id,
        system_prompt: p.system_prompt,
        provider_id: p.provider_id,
        model: p.model,
        auto_reply: p.auto_reply,
        handoff: p.handoff,
        data_collection: p.data_collection,
        allowed_actions: p.allowed_actions,
        disclosure_mode: p.disclosure_mode,
        status: p.status,
        ...patch,
    };
}

export function useAIProfiles() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: agentKeys.all(ws.id),
        queryFn: async () => (await unwrap(api.GET('/ai/profiles'))).data,
    });
}

export function useAIProfile(id: string | undefined) {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useQuery({
        queryKey: agentKeys.profile(ws.id, id ?? '-'),
        enabled: Boolean(id),
        placeholderData: () =>
            qc
                .getQueryData<AIProfile[]>(agentKeys.all(ws.id))
                ?.find((p) => p.id === id),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/ai/profiles/{profileId}', {
                        params: { path: { profileId: id! } },
                    }),
                )
            ).data,
    });
}

/** Saves a change to a profile (fetches the current one first). */
export function useUpdateAIProfile(id: string) {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (patch: Partial<AIProfileInput>) => {
            const current = (
                await unwrap(
                    api.GET('/ai/profiles/{profileId}', {
                        params: { path: { profileId: id } },
                    }),
                )
            ).data;
            return (
                await unwrap(
                    api.PUT('/ai/profiles/{profileId}', {
                        params: { path: { profileId: id } },
                        body: profileInput(current, patch),
                    }),
                )
            ).data;
        },
        onSuccess: (p) => {
            qc.setQueryData(agentKeys.profile(ws.id, id), p);
            qc.setQueryData<AIProfile[]>(agentKeys.all(ws.id), (list) =>
                list?.map((x) => (x.id === p.id ? p : x)),
            );
        },
    });
}

/** The conversation's AI mode (off, suggest, auto reply, approve first). */
export function useSetConversationAIMode(conversationId: string) {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (mode: ConversationAIMode) =>
            (
                await unwrap(
                    api.PUT('/conversations/{conversationId}/ai-mode', {
                        params: { path: { conversationId } },
                        body: { mode },
                    }),
                )
            ).data,
        onSuccess: (c) => {
            applyConversation(qc, ws.id, c);
            void qc.invalidateQueries({ queryKey: qk.conversations(ws.id) });
            void qc.invalidateQueries({
                queryKey: qk.events(ws.id, conversationId),
            });
        },
    });
}
