import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';

import { unwrap } from '@/api/client';
import { wsKey } from '@/api/query';
import { useApi, useCan, useMe } from '@/api/use-api';
import { debounce } from '@/features/inbox/live';
import {
    RESYNCED,
    useRealtimeChannel,
    useRealtimeEvents,
    useRealtimeState,
} from '@/realtime/realtime';

import {
    applyCampaign,
    isSending,
    type CampaignEvent,
    type OpsOverview,
} from './model';

export const dashboardKeys = {
    ops: (ws: string, tz: string) => wsKey(ws, 'ops-overview', tz),
    all: (ws: string) => wsKey(ws, 'ops-overview'),
};

/** Polling interval while a campaign sends and the socket is down. */
export const POLL_MS = 10_000;

/**
 * The operations center (GET /ops/overview) in the member's time zone.
 * Live through realtime (useOpsLive); while a campaign sends and the
 * connection is down it polls every 10 seconds instead.
 */
export function useOpsOverview() {
    const { api, ws } = useApi();
    const me = useMe();
    const tz = me.data?.user.timezone || 'UTC';
    const state = useRealtimeState();
    return useQuery({
        queryKey: dashboardKeys.ops(ws.id, tz),
        enabled: Boolean(me.data),
        refetchInterval: (q) =>
            state !== 'connected' && isSending(q.state.data) ? POLL_MS : false,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/ops/overview', { params: { query: { tz } } }),
                )
            ).data,
    });
}

/**
 * Keeps the overview current like the panel's OpsCenter: campaign events
 * update rows in place, ops hints and inbox events re-read it (grouped
 * within a second), a re-sync re-reads everything.
 */
export function useOpsLive() {
    const { ws } = useApi();
    const can = useCan();
    const me = useMe();
    const tz = me.data?.user.timezone || 'UTC';
    const qc = useQueryClient();
    useRealtimeChannel('system:ops');
    useRealtimeChannel(can('campaigns.read') ? 'campaign:all' : undefined);
    const key = dashboardKeys.ops(ws.id, tz);
    const refetch = useMemo(
        () =>
            debounce(
                () =>
                    void qc.invalidateQueries({
                        queryKey: dashboardKeys.all(ws.id),
                    }),
                800,
            ),
        [qc, ws.id],
    );
    useEffect(() => () => refetch.cancel(), [refetch]);
    useRealtimeEvents((channel, e) => {
        if (e.type === RESYNCED || e.type === 'ops.updated') {
            refetch();
            return;
        }
        if (
            (e.type === 'campaign.updated' || e.type === 'campaign.progress') &&
            channel === 'campaign:all'
        ) {
            const data = qc.getQueryData<OpsOverview>(key);
            if (!data?.campaigns) return;
            const res = applyCampaign(
                data.campaigns.active,
                e as CampaignEvent,
            );
            if (res.list !== data.campaigns.active)
                qc.setQueryData<OpsOverview>(key, {
                    ...data,
                    campaigns: { ...data.campaigns, active: res.list },
                });
            if (res.refetch) refetch();
            return;
        }
        if (
            (channel.startsWith('inbox:') || channel.startsWith('personal:')) &&
            (e.type === 'conversation.updated' ||
                e.type === 'conversation.handoff' ||
                e.type === 'message.created')
        )
            refetch();
    });
}

/** Pauses a sending campaign from the overview. */
export function usePauseCampaign() {
    const { api, ws } = useApi();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (id: string) =>
            unwrap(
                api.POST('/campaigns/{campaignId}/pause', {
                    params: { path: { campaignId: id } },
                }),
            ),
        onSettled: () =>
            qc.invalidateQueries({ queryKey: dashboardKeys.all(ws.id) }),
    });
}
