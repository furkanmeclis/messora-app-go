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
    OPS_SECTIONS,
    type CampaignEvent,
    type OpsOverview,
} from './model';

export const dashboardKeys = {
    ops: (ws: string, tz: string) => wsKey(ws, 'ops-overview', tz),
    all: (ws: string) => wsKey(ws, 'ops-overview'),
};

/** Polling interval while a campaign sends and the socket is down. */
export const POLL_MS = 10_000;

/** The week's figures are read again at most once a minute. */
export const PULSE_MS = 60_000;

/** When each overview query last asked for the figures. */
const pulseRead = new Map<string, number>();

/**
 * The sections to ask for: all of them, but the figures (`pulse`, the
 * costliest part) only when the answer before is older than a minute.
 */
export function sectionsFor(
    hasPrevious: boolean,
    pulseAt: number | undefined,
    now: number,
) {
    const pulse = !hasPrevious || !pulseAt || now - pulseAt >= PULSE_MS;
    return pulse ? OPS_SECTIONS : OPS_SECTIONS.filter((s) => s !== 'pulse');
}

/**
 * The operations center (GET /ops/overview) in the member's time zone.
 * Live through realtime (useOpsLive); while a campaign sends and the
 * connection is down it polls every 10 seconds instead. The home and the
 * inbox's waiting strip share it, so both count the same.
 */
export function useOpsOverview(enabled = true) {
    const { api, ws } = useApi();
    const me = useMe();
    const qc = useQueryClient();
    const tz = me.data?.user.timezone || 'UTC';
    const state = useRealtimeState();
    const key = dashboardKeys.ops(ws.id, tz);
    return useQuery({
        queryKey: key,
        enabled: enabled && Boolean(me.data),
        refetchInterval: (q) =>
            state !== 'connected' && isSending(q.state.data) ? POLL_MS : false,
        queryFn: async () => {
            const previous = qc.getQueryData<OpsOverview>(key);
            const id = JSON.stringify(key);
            const now = Date.now();
            const sections = sectionsFor(
                Boolean(previous),
                pulseRead.get(id),
                now,
            );
            const withPulse = sections.includes('pulse');
            const data = (
                await unwrap(
                    api.GET('/ops/overview', {
                        params: { query: { tz, sections: [...sections] } },
                        // The API reads one comma-separated value.
                        querySerializer: {
                            array: { style: 'form', explode: false },
                        },
                    }),
                )
            ).data;
            if (withPulse) {
                pulseRead.set(id, now);
                return data;
            }
            return previous?.pulse ? { ...data, pulse: previous.pulse } : data;
        },
    });
}

/**
 * Keeps the overview current like the panel's OpsCenter: campaign events
 * update rows in place, ops hints and inbox events re-read it (grouped
 * within a second), a re-sync re-reads everything. `messages: false` skips
 * new messages (the inbox's strip: a new conversation also updates it).
 */
export function useOpsLive({
    enabled = true,
    messages = true,
}: { enabled?: boolean; messages?: boolean } = {}) {
    const { ws } = useApi();
    const can = useCan();
    const me = useMe();
    const tz = me.data?.user.timezone || 'UTC';
    const qc = useQueryClient();
    useRealtimeChannel(enabled ? 'system:ops' : undefined);
    useRealtimeChannel(
        enabled && can('campaigns.read') ? 'campaign:all' : undefined,
    );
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
        if (!enabled) return;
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
                (messages && e.type === 'message.created'))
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
