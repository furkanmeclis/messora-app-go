import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { unwrap, unwrapEmpty, type Schemas } from '@/api/client';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';
import { randomUUID } from 'expo-crypto';

export type Template = Schemas['Template'];
export type TemplateDraft = Schemas['TemplateDraft'];

export const templateKeys = {
    all: (ws: string) => wsKey(ws, 'tpl'),
    list: (ws: string, accountId?: string) =>
        wsKey(ws, 'tpl', 'list', accountId ?? 'all'),
    one: (ws: string, id: string) => wsKey(ws, 'tpl', 'one', id),
    drafts: (ws: string) => wsKey(ws, 'tpl', 'drafts'),
    draft: (ws: string, id: string) => wsKey(ws, 'tpl', 'draft', id),
    defaults: (ws: string) => wsKey(ws, 'tpl', 'defaults'),
    accounts: (ws: string) => wsKey(ws, 'tpl', 'accounts'),
};

/** Every template of the workspace (or one account), any status. */
export function useTemplateList(accountId?: string) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: templateKeys.list(ws.id, accountId),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/templates', {
                        params: {
                            query: accountId ? { account_id: accountId } : {},
                        },
                    }),
                )
            ).data,
    });
}

export function useTemplate(id: string | undefined) {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useQuery({
        queryKey: templateKeys.one(ws.id, id ?? '-'),
        enabled: Boolean(id),
        placeholderData: () => {
            for (const [, data] of qc.getQueriesData<Template[]>({
                queryKey: wsKey(ws.id, 'tpl', 'list'),
            }))
                for (const x of data ?? []) if (x.id === id) return x;
            return undefined;
        },
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/templates/{templateId}', {
                        params: { path: { templateId: id! } },
                    }),
                )
            ).data,
    });
}

export function useDeleteTemplate() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) =>
            unwrapEmpty(
                api.DELETE('/templates/{templateId}', {
                    params: { path: { templateId: id } },
                }),
            ),
        onSuccess: () => {
            void qc.invalidateQueries({ queryKey: templateKeys.all(ws.id) });
            // The inbox's template sender caches per account.
            void qc.invalidateQueries({ queryKey: wsKey(ws.id, 'templates') });
        },
    });
}

/** Submits a template to Meta for review (it starts as PENDING). */
export function useCreateTemplate() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (args: {
            body: Schemas['CreateTemplateRequest'];
            idempotencyKey?: string;
        }) =>
            (
                await unwrap(
                    api.POST('/templates', {
                        params: {
                            header: {
                                'Idempotency-Key':
                                    args.idempotencyKey ?? randomUUID(),
                            },
                        },
                        body: args.body,
                    }),
                )
            ).data,
        onSuccess: () =>
            qc.invalidateQueries({ queryKey: templateKeys.all(ws.id) }),
    });
}

export function useTemplateDrafts(enabled = true) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: templateKeys.drafts(ws.id),
        enabled,
        queryFn: async () => (await unwrap(api.GET('/template-drafts'))).data,
    });
}

export function useTemplateDraft(id: string | undefined) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: templateKeys.draft(ws.id, id ?? '-'),
        enabled: Boolean(id),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/template-drafts/{draftId}', {
                        params: { path: { draftId: id! } },
                    }),
                )
            ).data,
    });
}

/**
 * Saves the builder as a draft. Drafts cannot be edited in place, so
 * saving an opened draft stores a new one and removes the old.
 */
export function useSaveDraft() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (args: {
            body: Schemas['CreateTemplateDraftRequest'];
            replaces?: string;
        }) => {
            const saved = (
                await unwrap(api.POST('/template-drafts', { body: args.body }))
            ).data;
            if (args.replaces)
                await unwrapEmpty(
                    api.DELETE('/template-drafts/{draftId}', {
                        params: { path: { draftId: args.replaces } },
                    }),
                ).catch(() => undefined);
            return saved;
        },
        onSuccess: () =>
            qc.invalidateQueries({ queryKey: templateKeys.drafts(ws.id) }),
    });
}

export function useDeleteDraft() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) =>
            unwrapEmpty(
                api.DELETE('/template-drafts/{draftId}', {
                    params: { path: { draftId: id } },
                }),
            ),
        onSuccess: () =>
            qc.invalidateQueries({ queryKey: templateKeys.drafts(ws.id) }),
    });
}

/** The workspace's defaults for new templates (may be unavailable). */
export function useTemplateDefaults() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: templateKeys.defaults(ws.id),
        staleTime: 10 * 60_000,
        retry: false,
        queryFn: async () =>
            (await unwrap(api.GET('/settings/template-defaults'))).data,
    });
}

/** The WhatsApp accounts templates belong to (needs channels.read). */
export function useWhatsAppAccounts(enabled = true) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: templateKeys.accounts(ws.id),
        enabled,
        staleTime: 10 * 60_000,
        queryFn: async () => (await unwrap(api.GET('/channels/accounts'))).data,
    });
}

/**
 * Meta reviews media headers with an example file: a library file becomes
 * the header's example handle.
 */
export function useSampleFromLibrary() {
    const { api } = useApi();
    return useMutation({
        mutationFn: async (args: { accountId: string; assetId: string }) =>
            (
                await unwrap(
                    api.POST('/templates/samples/library', {
                        body: {
                            account_id: args.accountId,
                            asset_id: args.assetId,
                        },
                    }),
                )
            ).data,
    });
}
