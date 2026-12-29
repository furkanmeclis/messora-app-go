import {
    keepPreviousData,
    useInfiniteQuery,
    useMutation,
    useQuery,
    useQueryClient,
    type InfiniteData,
    type QueryClient,
} from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';

import { unwrap, unwrapEmpty, type Schemas } from '@/api/client';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';
import { noteMoment } from '@/review/review';
import {
    RESYNCED,
    useRealtimeChannel,
    useRealtimeEvents,
} from '@/realtime/realtime';

import {
    applyCampaignEvent,
    FILTER_STATUSES,
    isActive,
    type Campaign,
    type CampaignAction,
    type CampaignFilter,
    type CampaignStatus,
} from './model';

/** What the server narrows the list by, besides the status. */
export type ListNarrow = {
    /** Part of the name, the template or a label. */
    q?: string;
    label_ids?: string[];
    label_match?: 'any' | 'all' | 'none';
};

export const campaignKeys = {
    all: (ws: string) => wsKey(ws, 'campaigns'),
    list: (ws: string, filter: CampaignFilter, narrow?: ListNarrow) =>
        wsKey(ws, 'campaigns', 'list', filter, ...(narrow ? [narrow] : [])),
    one: (ws: string, id: string) => wsKey(ws, 'campaigns', 'one', id),
    failed: (ws: string, id: string) => wsKey(ws, 'campaigns', 'failed', id),
    analytics: (ws: string, id: string) =>
        wsKey(ws, 'campaigns', 'analytics', id),
    health: (ws: string, id: string) => wsKey(ws, 'campaigns', 'health', id),
    buttons: (ws: string, id: string) => wsKey(ws, 'campaigns', 'buttons', id),
    breakdown: (ws: string, id: string, dim: string) =>
        wsKey(ws, 'campaigns', 'breakdown', id, dim),
    forecast: (ws: string, id: string) =>
        wsKey(ws, 'campaigns', 'forecast', id),
    preflight: (ws: string, body: unknown) =>
        wsKey(ws, 'campaigns', 'preflight', JSON.stringify(body)),
    phoneNumbers: (ws: string) => wsKey(ws, 'phone-numbers'),
    groups: (ws: string) => wsKey(ws, 'groups'),
    segments: (ws: string) => wsKey(ws, 'segments'),
};

export const CAMPAIGN_PAGE = 30;

type Page = Schemas['CampaignListResponse'];

/**
 * The campaigns of a filter, newest first, page by page. The API takes one
 * status at a time: a filter of several asks for each of them, and its
 * cursor holds one per status that has more.
 */
export function useCampaignList(
    filter: CampaignFilter = 'all',
    narrow?: ListNarrow,
) {
    const { api, ws } = useApi();
    return useInfiniteQuery({
        queryKey: campaignKeys.list(ws.id, filter, narrow),
        initialPageParam: undefined as string | undefined,
        queryFn: async ({ pageParam }): Promise<Page> => {
            const get = (status?: CampaignStatus, cursor?: string) =>
                unwrap(
                    api.GET('/campaigns', {
                        params: {
                            query: {
                                status,
                                cursor,
                                limit: CAMPAIGN_PAGE,
                                ...narrow,
                            },
                        },
                        querySerializer: {
                            array: { style: 'form', explode: false },
                        },
                    }),
                );
            const statuses = FILTER_STATUSES[filter];
            if (statuses.length < 2) return get(statuses[0], pageParam);
            const cursors = pageParam
                ? (JSON.parse(pageParam) as Record<string, string>)
                : undefined;
            const parts = await Promise.all(
                statuses
                    .filter((s) => !cursors || cursors[s])
                    .map(async (s) => ({
                        s,
                        page: await get(s, cursors?.[s]),
                    })),
            );
            const next = Object.fromEntries(
                parts.flatMap(({ s, page }) =>
                    page.meta.next_cursor ? [[s, page.meta.next_cursor]] : [],
                ),
            );
            return {
                data: parts
                    .flatMap((x) => x.page.data)
                    .sort((x, y) => y.created_at.localeCompare(x.created_at)),
                meta: {
                    ...parts[0]?.page.meta,
                    next_cursor: Object.keys(next).length
                        ? JSON.stringify(next)
                        : undefined,
                } as Page['meta'],
            };
        },
        getNextPageParam: (last) => last.meta.next_cursor || undefined,
        placeholderData: keepPreviousData,
    });
}

function findInLists(qc: QueryClient, wsId: string, id: string) {
    for (const [, data] of qc.getQueriesData<InfiniteData<Page>>({
        queryKey: wsKey(wsId, 'campaigns', 'list'),
    }))
        for (const p of data?.pages ?? [])
            for (const c of p.data) if (c.id === id) return c;
    return undefined;
}

export function useCampaign(id: string | undefined) {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    const q = useQuery({
        queryKey: campaignKeys.one(ws.id, id ?? '-'),
        enabled: Boolean(id),
        placeholderData: () => (id ? findInLists(qc, ws.id, id) : undefined),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/campaigns/{campaignId}', {
                        params: { path: { campaignId: id! } },
                    }),
                )
            ).data,
        // Fallback while sending, in case realtime is down.
        refetchInterval: (query) =>
            query.state.data && isActive(query.state.data.status)
                ? 5_000
                : false,
    });
    return q;
}

/** The signals of campaign protection and its stops, for a started campaign. */
export function useCampaignHealth(
    c: Pick<Campaign, 'id' | 'status'>,
    enabled = true,
) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: campaignKeys.health(ws.id, c.id),
        enabled: enabled && c.status !== 'draft' && c.status !== 'scheduled',
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/campaigns/{campaignId}/health', {
                        params: { path: { campaignId: c.id } },
                    }),
                )
            ).data,
        refetchInterval: isActive(c.status) ? 30_000 : false,
    });
}

/**
 * Live campaign counters: `campaign.updated` / `campaign.progress` on
 * `campaign:all` (and the campaign's own channel) patch the cached rows,
 * as the panel's list and dashboard do. A re-sync refetches.
 */
export function useCampaignsLive(campaignId?: string) {
    const { ws } = useApi();
    const qc = useQueryClient();
    useRealtimeChannel('campaign:all');
    useRealtimeChannel(campaignId ? `campaign:${campaignId}` : undefined);
    useRealtimeEvents((channel, e) => {
        if (!channel.startsWith('campaign:')) return;
        if (e.type === RESYNCED) {
            void qc.invalidateQueries({ queryKey: campaignKeys.all(ws.id) });
            return;
        }
        if (e.type !== 'campaign.updated' && e.type !== 'campaign.progress')
            return;
        const id = typeof e.campaign_id === 'string' ? e.campaign_id : '';
        if (!id) return;
        qc.setQueriesData<InfiniteData<Page>>(
            { queryKey: wsKey(ws.id, 'campaigns', 'list') },
            (data) =>
                data && {
                    ...data,
                    pages: data.pages.map((p) => ({
                        ...p,
                        data: p.data.map((c) => applyCampaignEvent(c, e)),
                    })),
                },
        );
        qc.setQueryData<Campaign>(campaignKeys.one(ws.id, id), (c) =>
            c ? applyCampaignEvent(c, e) : c,
        );
        if (e.type === 'campaign.updated')
            void qc.invalidateQueries({
                queryKey: campaignKeys.health(ws.id, id),
            });
        if (e.type === 'campaign.updated')
            void qc.invalidateQueries({
                queryKey: campaignKeys.analytics(ws.id, id),
            });
    });
}

function startBody(args: {
    scheduledAt?: string;
    confirmedCategory?: string;
    seen?: string;
    /** Whether taps on the template's buttons start their automations. */
    runButtons?: boolean | null;
}) {
    return {
        ...(args.scheduledAt ? { scheduled_at: args.scheduledAt } : {}),
        ...(args.confirmedCategory
            ? { confirmed_category: args.confirmedCategory }
            : {}),
        ...(args.runButtons != null
            ? { run_button_automations: args.runButtons }
            : {}),
        ...(args.seen ? { unchanged_since: args.seen } : {}),
    };
}

export function useCampaignAction(id: string) {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (
            args:
                | {
                      action: Exclude<
                          CampaignAction,
                          'delete' | 'start' | 'resume'
                      >;
                  }
                | { action: 'resume'; confirmedCategory?: string }
                | {
                      action: 'start';
                      scheduledAt?: string;
                      confirmedCategory?: string;
                      /** The state the person saw: a newer one is not sent. */
                      seen?: string;
                      runButtons?: boolean | null;
                  }
                | { action: 'delete' },
        ): Promise<Campaign | null> => {
            const path = { campaignId: id };
            switch (args.action) {
                case 'start': {
                    const started = (
                        await unwrap(
                            api.POST('/campaigns/{campaignId}/start', {
                                params: {
                                    path,
                                    header: { 'Idempotency-Key': randomUUID() },
                                },
                                body: startBody(args),
                            }),
                        )
                    ).data;
                    void noteMoment('campaign');
                    return started;
                }
                case 'pause':
                    return (
                        await unwrap(
                            api.POST('/campaigns/{campaignId}/pause', {
                                params: { path },
                            }),
                        )
                    ).data;
                case 'resume':
                    return (
                        await unwrap(
                            api.POST('/campaigns/{campaignId}/resume', {
                                params: { path },
                                body: args.confirmedCategory
                                    ? {
                                          confirmed_category:
                                              args.confirmedCategory,
                                      }
                                    : {},
                            }),
                        )
                    ).data;
                case 'cancel':
                    return (
                        await unwrap(
                            api.POST('/campaigns/{campaignId}/cancel', {
                                params: { path },
                            }),
                        )
                    ).data;
                case 'delete':
                    await unwrapEmpty(
                        api.DELETE('/campaigns/{campaignId}', {
                            params: { path },
                        }),
                    );
                    return null;
            }
        },
        onSuccess: (c) => {
            if (c) qc.setQueryData(campaignKeys.one(ws.id, id), c);
            else qc.removeQueries({ queryKey: campaignKeys.one(ws.id, id) });
            void qc.invalidateQueries({
                queryKey: campaignKeys.buttons(ws.id, id),
            });
            void qc.invalidateQueries({
                queryKey: wsKey(ws.id, 'campaigns', 'list'),
            });
        },
        // Somebody may have changed it meanwhile, and a refused resume can
        // pause it for its new category: show what it is now.
        onError: () =>
            void qc.invalidateQueries({
                queryKey: campaignKeys.one(ws.id, id),
            }),
    });
}

/** Plans when the people Meta put off are tried again. */
export function useSetResendPlan(id: string) {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (body: Schemas['CampaignResendPlan']) =>
            (
                await unwrap(
                    api.PUT('/campaigns/{campaignId}/resend-plan', {
                        params: { path: { campaignId: id } },
                        body,
                    }),
                )
            ).data,
        onSuccess: (c) => {
            qc.setQueryData(campaignKeys.one(ws.id, id), c);
            void qc.invalidateQueries({
                queryKey: wsKey(ws.id, 'campaigns', 'list'),
            });
        },
    });
}

export const FAILED_STATUSES = ['failed', 'rejected', 'blocked'];

/** Recipients that were not reached, with Meta's error (offset pages). */
export function useFailedRecipients(id: string, enabled = true) {
    const { api, ws } = useApi();
    return useInfiniteQuery({
        queryKey: campaignKeys.failed(ws.id, id),
        enabled,
        initialPageParam: 0,
        queryFn: async ({ pageParam }) =>
            unwrap(
                api.POST('/campaigns/{campaignId}/recipients/search', {
                    params: { path: { campaignId: id } },
                    body: {
                        filter: { status: FAILED_STATUSES },
                        offset: pageParam,
                        limit: 50,
                        sort: '-created',
                    },
                }),
            ),
        getNextPageParam: (last, pages) => {
            const loaded = pages.reduce((a, p) => a + p.data.length, 0);
            const total = last.meta.total ?? 0;
            return last.data.length > 0 && loaded < total ? loaded : undefined;
        },
    });
}

/** Someone the campaign was sent to, to show the message as they got it. */
export function useCampaignRecipient(id: string, enabled: boolean) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: wsKey(ws.id, 'campaigns', 'recipient-sample', id),
        enabled,
        staleTime: 5 * 60_000,
        meta: { persist: false },
        queryFn: async () => {
            const rows = (
                await unwrap(
                    api.POST('/campaigns/{campaignId}/recipients/search', {
                        params: { path: { campaignId: id } },
                        body: { filter: {}, offset: 0, limit: 5 },
                    }),
                )
            ).data;
            const contactId = rows.find((r) => r.contact_id)?.contact_id;
            if (!contactId) return null;
            return (
                await unwrap(
                    api.GET('/contacts/{contactId}', {
                        params: { path: { contactId } },
                    }),
                )
            ).data;
        },
    });
}

export function usePhoneNumbers() {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: campaignKeys.phoneNumbers(ws.id),
        staleTime: 5 * 60_000,
        queryFn: async () =>
            (await unwrap(api.GET('/channels/phone-numbers'))).data,
    });
}

export function useGroups(enabled = true) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: campaignKeys.groups(ws.id),
        enabled,
        staleTime: 5 * 60_000,
        queryFn: async () => (await unwrap(api.GET('/groups'))).data,
    });
}

export function useSegments(enabled = true) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: campaignKeys.segments(ws.id),
        enabled,
        staleTime: 5 * 60_000,
        queryFn: async () => (await unwrap(api.GET('/segments'))).data,
    });
}

/** Who would receive it (consent, opt-outs); debounced by the caller. */
export function usePreflight(body: Schemas['CampaignPreflightRequest'] | null) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: campaignKeys.preflight(ws.id, body),
        enabled: Boolean(body),
        staleTime: 30_000,
        meta: { persist: false },
        queryFn: async () =>
            (await unwrap(api.POST('/campaigns/preflight', { body: body! })))
                .data,
    });
}

export function useForecast(body: Schemas['CampaignForecastRequest'] | null) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: wsKey(
            ws.id,
            'campaigns',
            'forecast-new',
            JSON.stringify(body),
        ),
        enabled: Boolean(body),
        staleTime: 30_000,
        meta: { persist: false },
        retry: false,
        queryFn: async () =>
            (await unwrap(api.POST('/campaigns/forecast', { body: body! })))
                .data,
    });
}

/** Creates the campaign (a draft), then starts or schedules it. */
export function useCreateCampaign() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (args: {
            body: Schemas['CreateCampaignRequest'];
            start: boolean;
            scheduledAt?: string;
            /** The new template category the person agreed to. */
            confirmedCategory?: string;
            runButtons?: boolean | null;
            key: string;
        }) => {
            const created = (
                await unwrap(
                    api.POST('/campaigns', {
                        params: { header: { 'Idempotency-Key': args.key } },
                        body: args.body,
                    }),
                )
            ).data;
            if (!args.start) return created;
            const started = (
                await unwrap(
                    api.POST('/campaigns/{campaignId}/start', {
                        params: {
                            path: { campaignId: created.id },
                            header: {
                                // Agreeing to another category is a new request.
                                'Idempotency-Key': `${args.key}-start${args.confirmedCategory ?? ''}`,
                            },
                        },
                        body: startBody(args),
                    }),
                )
            ).data;
            void noteMoment('campaign');
            return started;
        },
        onSuccess: (c) => {
            qc.setQueryData(campaignKeys.one(ws.id, c.id), c);
            void qc.invalidateQueries({
                queryKey: wsKey(ws.id, 'campaigns', 'list'),
            });
        },
    });
}

/** Contacts of an audience to preview a message with. */
const SAMPLE = 10;

/**
 * Real contacts of an audience (a campaign's preview shows their values)
 * and, for "everyone", how many there are. Customers an earlier campaign
 * did not reach come from its recipients.
 */
export function useAudienceSample(
    audience: Schemas['CampaignAudience'] | undefined,
    enabled = true,
) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: wsKey(
            ws.id,
            'campaigns',
            'audience-sample',
            JSON.stringify(audience ?? null),
        ),
        enabled: enabled && Boolean(audience),
        staleTime: 5 * 60_000,
        meta: { persist: false },
        queryFn: async () => {
            const a = audience!;
            if (a.previous_campaign) {
                const rows = (
                    await unwrap(
                        api.POST('/campaigns/{campaignId}/recipients/search', {
                            params: {
                                path: {
                                    campaignId: a.previous_campaign.campaign_id,
                                },
                            },
                            body: {
                                filter: {
                                    status: a.previous_campaign.classes,
                                },
                                offset: 0,
                                limit: 3,
                            },
                        }),
                    )
                ).data;
                const ids = rows
                    .map((r) => r.contact_id)
                    .filter((x): x is string => Boolean(x));
                const contacts = await Promise.all(
                    ids.map(
                        async (contactId) =>
                            (
                                await unwrap(
                                    api.GET('/contacts/{contactId}', {
                                        params: { path: { contactId } },
                                    }),
                                )
                            ).data,
                    ),
                );
                return { contacts, total: undefined };
            }
            const res = await unwrap(
                api.GET('/contacts', {
                    params: {
                        query: {
                            tag_id: a.tag_id,
                            group_id: a.group_id,
                            segment_id: a.segment_id,
                            opted_out: false,
                            limit: SAMPLE,
                            page: 1,
                        },
                    },
                }),
            );
            return { contacts: res.data, total: res.meta.total };
        },
    });
}

/** A segment with its number of contacts (the list does not count). */
export function useSegment(id: string | undefined) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: wsKey(ws.id, 'segments', id ?? '-'),
        enabled: Boolean(id),
        staleTime: 60_000,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/segments/{segmentId}', {
                        params: { path: { segmentId: id! } },
                    }),
                )
            ).data,
    });
}

/** Ended campaigns, newest first: their unreached customers can be reused. */
export function useEndedCampaigns(enabled = true) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: wsKey(ws.id, 'campaigns', 'ended'),
        enabled,
        staleTime: 60_000,
        queryFn: async () => {
            const pages = await Promise.all(
                (['completed', 'cancelled', 'failed'] as const).map((status) =>
                    unwrap(
                        api.GET('/campaigns', {
                            params: { query: { status, limit: 50 } },
                        }),
                    ),
                ),
            );
            return pages
                .flatMap((p) => p.data)
                .sort((a, b) =>
                    (b.finished_at ?? b.created_at).localeCompare(
                        a.finished_at ?? a.created_at,
                    ),
                );
        },
    });
}

/**
 * Records the choice made in the İYS dialog with the text version shown
 * (audited; a failure to record does not block the choice).
 */
export function useRecordIysGateChoice() {
    const { api } = useApi();
    return useMutation({
        mutationFn: async (body: Schemas['IysGateChoiceRequest']) =>
            unwrapEmpty(api.POST('/iys/gate-choices', { body })),
    });
}
