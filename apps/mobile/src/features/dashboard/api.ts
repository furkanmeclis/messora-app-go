import {
    useMutation,
    useQuery,
    useQueryClient,
    type QueryClient,
    type QueryKey,
} from '@tanstack/react-query';
import { useEffect, useId, useMemo } from 'react';

import { ApiError, unwrap } from '@/api/client';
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
    type OpsSection,
} from './model';

export const dashboardKeys = {
    ops: (ws: string, tz: string) => wsKey(ws, 'ops-overview', tz),
    all: (ws: string) => wsKey(ws, 'ops-overview'),
};

/** Polling interval while a campaign sends and the socket is down. */
export const POLL_MS = 10_000;

/** The week's figures are read again at most once a minute. */
export const PULSE_MS = 60_000;

/** Who keeps an overview query live: the home, or only the inbox's strip. */
export type LiveMode = 'home' | 'strip';

type LiveEntry = { id: string; mode: LiveMode };

/**
 * Per query client (so per signed-in session, and fresh in every test):
 * when each overview query last read the figures, and who listens to it.
 */
type OpsClientState = {
    pulseAt: Map<string, number>;
    live: Map<string, LiveEntry[]>;
    /** Workspaces whose server does not know `pulse` (older than the app). */
    noPulse: Set<string>;
};

const clients = new WeakMap<QueryClient, OpsClientState>();

function stateOf(qc: QueryClient): OpsClientState {
    let s = clients.get(qc);
    if (!s) {
        s = { pulseAt: new Map(), live: new Map(), noPulse: new Set() };
        clients.set(qc, s);
    }
    return s;
}

const idOf = (key: QueryKey) => JSON.stringify(key);

/** The next read of this overview asks for the figures again. */
export function forcePulse(qc: QueryClient, key: QueryKey) {
    stateOf(qc).pulseAt.delete(idOf(key));
}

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
 * A server older than the figures answers 400 or 422 to a `sections` list
 * with `pulse` in it (the value is not in its enum).
 */
export function isPulseRejected(err: unknown) {
    return (
        err instanceof ApiError && (err.status === 400 || err.status === 422)
    );
}

/**
 * Reads the overview with these sections. When `pulse` is asked for and the
 * server rejects the list, asks once more without it and, when that works,
 * calls `onNoPulse`, so the home shows no figures but the rest (the waiting strip included)
 * still works. Any other error, or one on the second request, is thrown.
 */
export async function readOverview<T>(
    sections: readonly OpsSection[],
    get: (sections: OpsSection[]) => Promise<T>,
    onNoPulse: () => void,
): Promise<{ data: T; pulse: boolean }> {
    const pulse = sections.includes('pulse');
    try {
        return { data: await get([...sections]), pulse };
    } catch (err) {
        if (!pulse || !isPulseRejected(err)) throw err;
        const rest = sections.filter((s) => s !== 'pulse');
        const data = await get(rest);
        // Only a retry that works shows the server lacks `pulse`; a failed
        // one may be anything (offline, a bad time zone), so ask again later.
        onNoPulse();
        return { data, pulse: false };
    }
}

/**
 * The operations center (GET /ops/overview) in the member's time zone.
 * Live through realtime (useOpsLive); while a campaign sends and the
 * connection is down it polls every 10 seconds instead (`poll`). The home
 * and the inbox's waiting strip share it, so both count the same.
 */
export function useOpsOverview({
    enabled = true,
    poll = true,
}: { enabled?: boolean; poll?: boolean } = {}) {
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
            poll && state !== 'connected' && isSending(q.state.data)
                ? POLL_MS
                : false,
        queryFn: async () => {
            const previous = qc.getQueryData<OpsOverview>(key);
            const st = stateOf(qc);
            const read = st.pulseAt;
            const now = Date.now();
            const all = sectionsFor(
                Boolean(previous),
                read.get(idOf(key)),
                now,
            );
            // Asked once per session: a server without the figures keeps
            // answering without them.
            const sections = st.noPulse.has(ws.id)
                ? all.filter((s) => s !== 'pulse')
                : all;
            const { data, pulse: withPulse } = await readOverview(
                sections,
                async (list) =>
                    (
                        await unwrap(
                            api.GET('/ops/overview', {
                                params: { query: { tz, sections: list } },
                                // The API reads one comma-separated value.
                                querySerializer: {
                                    array: { style: 'form', explode: false },
                                },
                            }),
                        )
                    ).data,
                () => st.noPulse.add(ws.id),
            );
            if (withPulse) {
                read.set(idOf(key), now);
                return data;
            }
            return previous?.pulse ? { ...data, pulse: previous.pulse } : data;
        },
    });
}

/** Pull to refresh: everything again, the figures included. */
export function useOpsRefresh() {
    const { ws } = useApi();
    const me = useMe();
    const qc = useQueryClient();
    const tz = me.data?.user.timezone || 'UTC';
    return () => {
        const key = dashboardKeys.ops(ws.id, tz);
        forcePulse(qc, key);
        return qc.refetchQueries({ queryKey: key, exact: true });
    };
}

/** What a realtime event does to the overview, for one listener mode. */
export function opsEffect(
    mode: LiveMode,
    channel: string,
    type: string,
): 'resync' | 'refetch' | 'campaign' | null {
    if (type === RESYNCED) return 'resync';
    if (type === 'ops.updated') return 'refetch';
    if (
        (type === 'campaign.updated' || type === 'campaign.progress') &&
        channel === 'campaign:all'
    )
        return 'campaign';
    // Every message updates its conversation: the strip, mounted with the
    // inbox all day, leaves those to the time the data goes stale.
    if (
        mode === 'home' &&
        (channel.startsWith('inbox:') || channel.startsWith('personal:')) &&
        (type === 'conversation.updated' ||
            type === 'conversation.handoff' ||
            type === 'message.created')
    )
        return 'refetch';
    return null;
}

/**
 * The one listener that acts for a query: the first home if one is
 * mounted, else the first strip. The others stay quiet, so a mounted home
 * and inbox never refetch twice or cancel each other's request.
 */
export function isLiveLeader(entries: readonly LiveEntry[], id: string) {
    const leader = entries.find((x) => x.mode === 'home') ?? entries[0];
    return leader?.id === id;
}

/**
 * Keeps the overview current like the panel's OpsCenter: campaign events
 * update rows in place, ops hints re-read it (grouped within a second), a
 * re-sync re-reads everything with the figures. The home also re-reads on
 * inbox events; the strip (`mode: 'strip'`) does not. Only one listener
 * per query acts (see isLiveLeader).
 */
export function useOpsLive({
    enabled = true,
    mode = 'home',
}: { enabled?: boolean; mode?: LiveMode } = {}) {
    const { ws } = useApi();
    const can = useCan();
    const me = useMe();
    const tz = me.data?.user.timezone || 'UTC';
    const qc = useQueryClient();
    const id = useId();
    useRealtimeChannel(enabled ? 'system:ops' : undefined);
    useRealtimeChannel(
        enabled && can('campaigns.read') ? 'campaign:all' : undefined,
    );
    const key = dashboardKeys.ops(ws.id, tz);
    const name = idOf(key);
    useEffect(() => {
        if (!enabled) return;
        const live = stateOf(qc).live;
        live.set(name, [...(live.get(name) ?? []), { id, mode }]);
        return () => {
            const rest = (live.get(name) ?? []).filter((x) => x.id !== id);
            if (rest.length) live.set(name, rest);
            else live.delete(name);
        };
    }, [enabled, qc, name, id, mode]);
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
        if (!isLiveLeader(stateOf(qc).live.get(name) ?? [], id)) return;
        const effect = opsEffect(mode, channel, e.type);
        if (effect === 'resync') {
            forcePulse(qc, key);
            refetch();
        } else if (effect === 'refetch') refetch();
        else if (effect === 'campaign') {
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
        }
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
