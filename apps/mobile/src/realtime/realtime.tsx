import { useQueryClient } from '@tanstack/react-query';
import { Centrifuge, UnauthorizedError } from 'centrifuge';
import {
    createContext,
    useContext,
    useEffect,
    useRef,
    useState,
    useSyncExternalStore,
    type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import { ApiError, unwrap, type ApiClient } from '@/api/client';
import { wsKey } from '@/api/query';
import { useApi, useCan } from '@/api/use-api';
import { scheduleWidgetRefresh } from '@/widgets/sync';

import {
    ChannelPositions,
    EventDeduper,
    isInboxChannel,
    isSyncable,
    planCatchUp,
    planResync,
    sameWorkspace,
    type Position,
} from './sync';

/**
 * An event published by the API (apps/backend/internal/modules/realtime/events.go):
 * `type` (`<area>.<event>`), `v`, a unique `id` and `ts`.
 */
export type RealtimeEvent = {
    type: string;
    v: number;
    id?: string;
    ts?: string;
    /** Set on snapshots fetched by a re-sync instead of pushed live. */
    synced?: boolean;
    [key: string]: unknown;
};

/** Emitted on a channel after a re-sync (missed events not recoverable). */
export const RESYNCED = 'realtime.resynced';

export type RealtimeState = 'connecting' | 'connected' | 'disconnected';

type Listener = (channel: string, event: RealtimeEvent) => void;

type Ctx = {
    subscribe: (fn: Listener) => () => void;
    watch: (channel: string) => () => void;
    getState: () => RealtimeState;
    onState: (fn: () => void) => () => void;
};

const RealtimeContext = createContext<Ctx | null>(null);

/** Refusals for which retrying cannot help: Centrifugo stops asking. */
const UNAUTHORIZED = new Set([
    'UNAUTHORIZED',
    'SESSION_INVALID',
    'REFRESH_INVALID',
    'FORBIDDEN',
    'CHANNEL_FORBIDDEN',
    'MFA_SETUP_REQUIRED',
]);

function rethrow(err: unknown): never {
    if (
        err instanceof ApiError &&
        (UNAUTHORIZED.has(err.code) || err.status === 403)
    )
        throw new UnauthorizedError(err.message);
    throw err;
}

/** The workspace's Centrifugo endpoint (same origin, routed by Caddy). */
export function websocketUrl(origin: string): string {
    return `${origin.replace(/^http/, 'ws').replace(/\/$/, '')}/connection/websocket`;
}

/** Channels the role may read; the API checks again for every token. */
export function channelsFor(can: (p: string) => boolean): string[] {
    if (can('conversations.read_all')) return ['inbox:all'];
    if (can('conversations.read')) return ['inbox:unassigned'];
    return [];
}

function api(client: ApiClient) {
    return {
        connection: async () => {
            const r = await unwrap(
                client.POST('/realtime/connection-token'),
            ).catch(rethrow);
            return {
                token: r.data.token,
                channelPrefix: r.data.channel_prefix ?? '',
            };
        },
        subscription: async (channel: string) =>
            (
                await unwrap(
                    client.POST('/realtime/subscription-token', {
                        body: { channel },
                    }),
                ).catch(rethrow)
            ).data.token,
        sync: async (channel: string, since: string) =>
            (
                await unwrap(
                    client.GET('/realtime/sync', {
                        params: { query: { channel, since } },
                    }),
                )
            ).data,
    };
}

/**
 * One Centrifugo connection for the active workspace, like the panel's
 * (apps/web/src/components/realtime.tsx): channels are named without the
 * workspace prefix (`inbox:all`), copies of an event arrive once, and gaps
 * are closed through GET /realtime/sync. Where the panel re-renders the
 * page, the app invalidates the workspace's queries. The connection sleeps
 * while the app is in the background and catches up when it returns.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
    const { api: client, ws } = useApi();
    const can = useCan();
    const queryClient = useQueryClient();
    const channels = channelsFor(can);
    const key = channels.join(',');
    const listeners = useRef(new Set<Listener>());
    const stateListeners = useRef(new Set<() => void>());
    const state = useRef<RealtimeState>('connecting');
    const [generation, setGeneration] = useState(0);
    const watched = useRef(new Map<string, number>());
    const watchedAt = useRef(new Map<string, number>());
    const attach = useRef<((channel: string) => void) | null>(null);
    const detach = useRef<((channel: string) => void) | null>(null);

    const [ctx] = useState<Ctx>(() => ({
        subscribe: (fn) => {
            listeners.current.add(fn);
            return () => listeners.current.delete(fn);
        },
        watch: (channel) => {
            const n = (watched.current.get(channel) ?? 0) + 1;
            watched.current.set(channel, n);
            if (n === 1) {
                watchedAt.current.set(channel, Date.now());
                attach.current?.(channel);
            }
            return () => {
                const left = (watched.current.get(channel) ?? 1) - 1;
                if (left > 0) return void watched.current.set(channel, left);
                watched.current.delete(channel);
                watchedAt.current.delete(channel);
                detach.current?.(channel);
            };
        },
        getState: () => state.current,
        onState: (fn) => {
            stateListeners.current.add(fn);
            return () => stateListeners.current.delete(fn);
        },
    }));

    useEffect(() => {
        const calls = api(client);
        const setState = (s: RealtimeState) => {
            state.current = s;
            stateListeners.current.forEach((fn) => fn());
        };
        const startedAt = Date.now();
        let cancelled = false;
        let c: Centrifuge | null = null;
        let heartbeat: ReturnType<typeof setInterval> | undefined;
        let retry: ReturnType<typeof setTimeout> | undefined;
        let reloadTimer: ReturnType<typeof setTimeout> | undefined;
        let prefix = '';
        const toWire = (channel: string) => prefix + channel;
        const toLogical = (wire: string) => {
            if (!prefix) return wire;
            return wire.startsWith(prefix) ? wire.slice(prefix.length) : null;
        };
        const dedupe = new EventDeduper(2000);
        const positions = new ChannelPositions();
        const emit = (channel: string, data: unknown) => {
            if (cancelled || !data || typeof data !== 'object') return;
            const event = data as RealtimeEvent;
            if (dedupe.seen(event.id)) return;
            listeners.current.forEach((fn) => fn(channel, event));
            // Inbox and campaign activity: the home-screen widgets follow,
            // once per quiet period.
            if (
                isInboxChannel(channel) ||
                (typeof event.type === 'string' &&
                    event.type.startsWith('campaign'))
            )
                scheduleWidgetRefresh();
        };
        // Too much was missed: everything of the workspace is re-read.
        const reload = () => {
            clearTimeout(reloadTimer);
            reloadTimer = setTimeout(
                () =>
                    void queryClient.invalidateQueries({
                        queryKey: wsKey(ws.id),
                    }),
                300,
            );
        };
        const fetchSince = async (channel: string, since: string) => {
            const res = await calls
                .sync(toWire(channel), since)
                .catch(() => null);
            if (cancelled) return;
            if (!res || res.has_more) return reload();
            for (const e of res.events) emit(channel, { ...e, synced: true });
        };
        const resync = async (channel: string, last: Position | undefined) => {
            if (!isSyncable(channel)) return;
            const plan = planResync(last, Date.now());
            if (plan.kind === 'reload') return reload();
            await fetchSince(channel, plan.since);
            emit(channel, { type: RESYNCED, v: 1, synced: true });
        };
        const catchUp = (channel: string) => {
            if (!isSyncable(channel)) return;
            const plan = planCatchUp(
                watchedAt.current.get(channel) ?? startedAt,
                Date.now(),
            );
            if (plan.kind === 'reload') return reload();
            void fetchSince(channel, plan.since);
        };
        const onSubscribed = (s: {
            channel: string;
            wasRecovering: boolean;
            recovered: boolean;
            streamPosition?: { offset: number; epoch: string };
        }) => {
            const channel = toLogical(s.channel);
            if (channel === null) return;
            const last = positions.get(channel);
            if (!last) catchUp(channel);
            else if (s.wasRecovering && !s.recovered)
                void resync(channel, last);
            positions.mark(channel, Date.now(), s.streamPosition);
        };
        const onPublication = (p: {
            channel: string;
            data: unknown;
            offset?: number;
        }) => {
            const channel = toLogical(p.channel);
            if (channel === null) return;
            positions.mark(channel, Date.now(), { offset: p.offset });
            emit(channel, p.data);
        };
        const startOver = () => {
            if (cancelled) return;
            cancelled = true;
            setGeneration((g) => g + 1);
        };

        const start = (first: { token: string; channelPrefix: string }) => {
            prefix = first.channelPrefix;
            const centrifuge = new Centrifuge(websocketUrl(ws.origin), {
                token: first.token,
                getToken: () =>
                    calls.connection().then((t) => {
                        if (!sameWorkspace(prefix, t.channelPrefix)) {
                            startOver();
                            throw new UnauthorizedError('workspace changed');
                        }
                        return t.token;
                    }),
                name: 'messora-mobile',
                maxReconnectDelay: 10_000,
            });
            c = centrifuge;
            const serverChannels = new Set<string>();
            centrifuge.on('connecting', () => setState('connecting'));
            centrifuge.on('connected', () => setState('connected'));
            centrifuge.on('disconnected', () => setState('disconnected'));
            centrifuge.on('publication', onPublication);
            centrifuge.on('subscribed', (s) => {
                const channel = toLogical(s.channel);
                if (channel !== null) serverChannels.add(channel);
                onSubscribed(s);
            });
            const fixed = new Set(key ? key.split(',') : []);
            const subscribeTo = (channel: string) => {
                if (centrifuge.getSubscription(toWire(channel))) return;
                const sub = centrifuge.newSubscription(toWire(channel), {
                    getToken: (s) => calls.subscription(s.channel),
                });
                sub.on('publication', onPublication);
                sub.on('subscribed', onSubscribed);
                sub.subscribe();
            };
            fixed.forEach(subscribeTo);
            watched.current.forEach((_, channel) => subscribeTo(channel));
            attach.current = subscribeTo;
            detach.current = (channel) => {
                if (fixed.has(channel)) return;
                const sub = centrifuge.getSubscription(toWire(channel));
                if (!sub) return;
                sub.unsubscribe();
                centrifuge.removeSubscription(sub);
                positions.forget(channel);
            };
            heartbeat = setInterval(() => {
                if (centrifuge.state !== 'connected') return;
                const now = Date.now();
                serverChannels.forEach((ch) => positions.mark(ch, now));
                for (const sub of Object.values(centrifuge.subscriptions())) {
                    const ch = toLogical(sub.channel);
                    if (sub.state === 'subscribed' && ch !== null)
                        positions.mark(ch, now);
                }
            }, 30_000);
            centrifuge.connect();
        };
        const connect = (attempt: number) => {
            calls
                .connection()
                .then((first) => {
                    if (!cancelled) start(first);
                })
                .catch((err: unknown) => {
                    if (cancelled) return;
                    setState('disconnected');
                    if (err instanceof UnauthorizedError) return;
                    const delay = Math.min(10_000, 500 * 2 ** attempt);
                    retry = setTimeout(() => connect(attempt + 1), delay);
                });
        };
        // Background: disconnect (the OS would kill the socket anyway).
        // Foreground: reconnect; recovery or a re-sync closes the gap.
        const appState = AppState.addEventListener('change', (s) => {
            if (!c) return;
            if (s === 'background') c.disconnect();
            else if (s === 'active' && c.state === 'disconnected') c.connect();
        });
        connect(0);
        return () => {
            cancelled = true;
            attach.current = null;
            detach.current = null;
            appState.remove();
            clearTimeout(retry);
            clearTimeout(reloadTimer);
            clearInterval(heartbeat);
            if (c) {
                c.disconnect();
                for (const sub of Object.values(c.subscriptions()))
                    c.removeSubscription(sub);
            }
        };
    }, [client, ws.id, ws.origin, key, generation, queryClient]);

    return (
        <RealtimeContext.Provider value={ctx}>
            {children}
        </RealtimeContext.Provider>
    );
}

function useCtx(): Ctx | null {
    return useContext(RealtimeContext);
}

/** Calls fn for every event of the workspace. */
export function useRealtimeEvents(fn: Listener) {
    const ctx = useCtx();
    const ref = useRef(fn);
    useEffect(() => {
        ref.current = fn;
    });
    useEffect(() => ctx?.subscribe((c, e) => ref.current(c, e)), [ctx]);
}

/** Subscribes to channel while the calling component is mounted. */
export function useRealtimeChannel(channel: string | undefined) {
    const ctx = useCtx();
    useEffect(
        () => (channel && ctx ? ctx.watch(channel) : undefined),
        [channel, ctx],
    );
}

export function useRealtimeState(): RealtimeState {
    const ctx = useCtx();
    return useSyncExternalStore(
        (fn) => ctx?.onState(fn) ?? (() => undefined),
        () => ctx?.getState() ?? 'disconnected',
        () => 'connecting',
    );
}
