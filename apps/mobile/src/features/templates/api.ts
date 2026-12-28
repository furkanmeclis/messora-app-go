import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
    ApiError,
    toApiError,
    unwrap,
    unwrapEmpty,
    type Schemas,
} from '@/api/client';
import { qk } from '@/api/keys';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';
import { randomUUID } from 'expo-crypto';

export type Template = Schemas['Template'];
export type TemplateDraft = Schemas['TemplateDraft'];
export type TemplateTag = Schemas['TemplateTag'];
export type TemplateUsage = Schemas['TemplateUsage'];
export type TemplateStats = Schemas['TemplateStats'];
export type TimelineEntry = Schemas['TemplateTimelineEntry'];

export const templateKeys = {
    all: (ws: string) => wsKey(ws, 'tpl'),
    list: (ws: string, accountId?: string) =>
        wsKey(ws, 'tpl', 'list', accountId ?? 'all'),
    one: (ws: string, id: string) => wsKey(ws, 'tpl', 'one', id),
    tags: (ws: string) => wsKey(ws, 'tpl', 'tags'),
    usage: (ws: string, id: string) => wsKey(ws, 'tpl', 'usage', id),
    timeline: (ws: string, id: string) => wsKey(ws, 'tpl', 'timeline', id),
    stats: (ws: string, id: string, days: number) =>
        wsKey(ws, 'tpl', 'stats', id, String(days)),
    drafts: (ws: string) => wsKey(ws, 'tpl', 'drafts'),
    draft: (ws: string, id: string) => wsKey(ws, 'tpl', 'draft', id),
    defaults: (ws: string) => wsKey(ws, 'tpl', 'defaults'),
    accounts: (ws: string) => wsKey(ws, 'tpl', 'accounts'),
};

/**
 * Null where the server has no such endpoint yet (a workspace on an older
 * version) or the member may not read it: that part is then left out.
 */
async function orNull<T>(call: Promise<T>): Promise<T | null> {
    try {
        return await call;
    } catch (e) {
        if (e instanceof ApiError && [403, 404, 405].includes(e.status))
            return null;
        throw e;
    }
}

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

/** One template; `fresh` reads it again even when it was just read. */
export function useTemplate(id: string | undefined, fresh = false) {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useQuery({
        queryKey: templateKeys.one(ws.id, id ?? '-'),
        enabled: Boolean(id),
        refetchOnMount: fresh ? 'always' : undefined,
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

/** What happened to a template, newest first. */
export function useTemplateTimeline(id: string) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: templateKeys.timeline(ws.id, id),
        queryFn: () =>
            orNull(
                unwrap(
                    api.GET('/templates/{templateId}/timeline', {
                        params: { path: { templateId: id } },
                    }),
                ).then((r) => r.data),
            ),
    });
}

/** Where a template is used, and whether it can be edited now. */
export function useTemplateUsage(id: string | undefined) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: templateKeys.usage(ws.id, id ?? '-'),
        enabled: Boolean(id),
        queryFn: () =>
            orNull(
                unwrap(
                    api.GET('/templates/{templateId}/usage', {
                        params: { path: { templateId: id! } },
                    }),
                ).then((r) => r.data),
            ),
    });
}

/** What was sent with a template in the last `days` days. */
export function useTemplateStats(id: string, days: number) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: templateKeys.stats(ws.id, id, days),
        queryFn: () => {
            const to = new Date();
            const from = new Date(to.getTime() - days * 86_400_000);
            return orNull(
                unwrap(
                    api.GET('/templates/{templateId}/stats', {
                        params: {
                            path: { templateId: id },
                            query: {
                                from: from.toISOString(),
                                to: to.toISOString(),
                            },
                        },
                    }),
                ).then((r) => r.data),
            );
        },
    });
}

/** The workspace's template tags; null on a server without them. */
export function useTemplateTags(enabled = true) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: templateKeys.tags(ws.id),
        enabled,
        queryFn: () =>
            orNull(unwrap(api.GET('/template-tags')).then((r) => r.data)),
    });
}

/** Tags are drawn on the templates: a change reads all of them again. */
function useTagChange<A, R>(mutationFn: (args: A) => Promise<R>) {
    const { ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn,
        onSuccess: () =>
            qc.invalidateQueries({ queryKey: templateKeys.all(ws.id) }),
    });
}

/** Creates a tag, or changes the one with `id`. */
export function useSaveTemplateTag() {
    const { api } = useApi();
    return useTagChange(
        async (args: { id?: string; name: string; color: string }) => {
            const body = { name: args.name, color: args.color };
            return (
                await unwrap(
                    args.id
                        ? api.PATCH('/template-tags/{templateTagId}', {
                              params: { path: { templateTagId: args.id } },
                              body,
                          })
                        : api.POST('/template-tags', { body }),
                )
            ).data;
        },
    );
}

export function useDeleteTemplateTag() {
    const { api } = useApi();
    return useTagChange((id: string) =>
        unwrapEmpty(
            api.DELETE('/template-tags/{templateTagId}', {
                params: { path: { templateTagId: id } },
            }),
        ),
    );
}

/** Replaces a template's tags, in all of its languages. */
export function useSetTemplateTags(templateId: string) {
    const { api } = useApi();
    return useTagChange((tagIds: string[]) =>
        unwrap(
            api.PUT('/templates/{templateId}/tags', {
                params: { path: { templateId } },
                body: { tag_ids: tagIds },
            }),
        ),
    );
}

/**
 * Replaces what a submitted template says. `template` is what Meta has
 * now; without it the company has to approve the change first (202).
 */
export function useUpdateTemplate(templateId: string) {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (
            body: Schemas['UpdateTemplateRequest'],
        ): Promise<{ template?: Template }> => {
            const { data, error, response } = await api.PATCH(
                '/templates/{templateId}',
                { params: { path: { templateId } }, body },
            );
            if (error !== undefined || !response.ok)
                throw toApiError(response.status, error);
            return response.status === 202
                ? {}
                : { template: data!.data as Template };
        },
        onSuccess: ({ template }) => {
            if (template)
                qc.setQueryData(templateKeys.one(ws.id, templateId), template);
            else void qc.invalidateQueries({ queryKey: qk.myApprovals(ws.id) });
            void qc.invalidateQueries({ queryKey: templateKeys.all(ws.id) });
            void qc.invalidateQueries({ queryKey: wsKey(ws.id, 'templates') });
        },
        // Its state may have changed in the meantime.
        onError: () =>
            qc.invalidateQueries({
                queryKey: templateKeys.usage(ws.id, templateId),
            }),
    });
}
