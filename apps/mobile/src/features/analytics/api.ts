import { useQuery } from '@tanstack/react-query';

import { unwrap } from '@/api/client';
import { wsKey } from '@/api/query';
import { useApi } from '@/api/use-api';
import { campaignKeys } from '@/features/campaigns/api';
import {
    isActive,
    type Campaign,
    type CampaignStatus,
} from '@/features/campaigns/model';

import type { ActivityQuery } from './activity';
import type { BreakdownDimension } from './model';

/**
 * The campaign's analysis (refreshes while it is still sending). With
 * `activity` the answer also has `series`: that part of the campaign over
 * time. A server that does not know it yet leaves it out.
 */
export function useCampaignAnalytics(
    id: string | undefined,
    status?: CampaignStatus,
    activity?: ActivityQuery,
) {
    const { api, ws } = useApi();
    const key = campaignKeys.analytics(ws.id, id ?? '-');
    return useQuery({
        queryKey: activity ? [...key, activity] : key,
        enabled: Boolean(id),
        refetchInterval: status && isActive(status) ? 15_000 : false,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/campaigns/{campaignId}/analytics', {
                        params: { path: { campaignId: id! }, query: activity },
                    }),
                )
            ).data,
    });
}

export function useCampaignBreakdown(
    id: string | undefined,
    dimension: BreakdownDimension,
) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: campaignKeys.breakdown(ws.id, id ?? '-', dimension),
        enabled: Boolean(id),
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/campaigns/{campaignId}/breakdown', {
                        params: {
                            path: { campaignId: id! },
                            query: { dimension },
                        },
                    }),
                )
            ).data,
    });
}

/** Forecast vs actual; a 404 means no forecast was recorded. */
export function useCampaignForecastVsActual(id: string | undefined) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: campaignKeys.forecast(ws.id, id ?? '-'),
        enabled: Boolean(id),
        retry: false,
        queryFn: async () => {
            const res = await api.GET('/campaigns/{campaignId}/forecast', {
                params: { path: { campaignId: id! } },
            });
            if (res.response.status === 404) return null;
            return (await unwrap(Promise.resolve(res))).data;
        },
    });
}

/** The most campaigns the overview reads. */
const PAGES = 3;
const PAGE = 200;

/**
 * The campaigns an overview of the last `days` days needs. The list comes
 * by creation date: a campaign scheduled up to 60 days ahead is still
 * found. `capped` when there are more than the overview reads.
 */
export function useRecentCampaigns(days: number, enabled = true) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: wsKey(ws.id, 'campaigns', 'period', days),
        enabled,
        staleTime: 60_000,
        queryFn: async () => {
            const oldest = new Date(
                Date.now() - (days + 60) * 86_400_000,
            ).toISOString();
            const out: Campaign[] = [];
            let cursor: string | undefined;
            for (let i = 0; i < PAGES; i++) {
                const page = await unwrap(
                    api.GET('/campaigns', {
                        params: { query: { cursor, limit: PAGE } },
                    }),
                );
                out.push(...page.data);
                cursor = page.meta.next_cursor || undefined;
                const last = page.data[page.data.length - 1];
                if (!cursor || !last || last.created_at < oldest)
                    return { campaigns: out, capped: false };
            }
            return { campaigns: out, capped: true };
        },
    });
}
