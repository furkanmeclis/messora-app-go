import { useQuery } from '@tanstack/react-query';

import { unwrap } from '@/api/client';
import { useApi } from '@/api/use-api';
import { campaignKeys } from '@/features/campaigns/api';
import { isActive, type CampaignStatus } from '@/features/campaigns/model';

import type { BreakdownDimension } from './model';

/** The campaign's analysis (refreshes while it is still sending). */
export function useCampaignAnalytics(
    id: string | undefined,
    status?: CampaignStatus,
) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: campaignKeys.analytics(ws.id, id ?? '-'),
        enabled: Boolean(id),
        refetchInterval: status && isActive(status) ? 15_000 : false,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/campaigns/{campaignId}/analytics', {
                        params: { path: { campaignId: id! } },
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
