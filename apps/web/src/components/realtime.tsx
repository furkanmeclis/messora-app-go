'use client';

import { Centrifuge, UnauthorizedError } from 'centrifuge';
import { useRouter } from 'next/navigation';
import {
    createContext,
    useContext,
    useEffect,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import {
    ChannelPositions,
    EventDeduper,
    isHintChannel,
    isSyncable,
    planCatchUp,
    planResync,
    RESYNCED,
    sameWorkspace,
    SUPPORT_CHANNEL,
    type Position,
} from '@/lib/realtime-sync';
import type { Schemas } from '@/lib/types';

/**
 * An event published by the API; see apps/backend/internal/modules/realtime/events.go.
 * Every event has `type` (`<area>.<event>`), `v`, a unique `id` and `ts`.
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

export { RESYNCED };

export type RealtimeState = 'connecting' | 'connected' | 'disconnected';

type Listener = (channel: string, event: RealtimeEvent) => void;

type Ctx = {
    subscribe: (fn: Listener) => () => void;
    /** The channels that already had an event or a RESYNCED. */
    announced: () => string[];
    /** Subscribes to channel while the returned function is not called. */
    watch: (channel: string) => () => void;
    getState: () => RealtimeState;
    onState: (fn: () => void) => () => void;
};

const RealtimeContext = createContext<Ctx | null>(null);

/** Codes for which retrying cannot help: Centrifugo stops asking. */
const UNAUTHORIZED = new Set([
    'UNAUTHORIZED',
    'SESSION_INVALID',
    'FORBIDDEN',
    'CHANNEL_FORBIDDEN',
    'MFA_SETUP_REQUIRED',
]);

type BffResult<T> =
    { ok: true; data: T } | { ok: false; code: string; message: string };

/**
 * Calls the BFF's realtime route (app/bff/realtime/route.ts). Failures that
 * retrying cannot fix throw UnauthorizedError (Centrifugo stops asking);
 * anything else is temporary and retried by the SDK with backoff.
 */
async function bff<T>(body: Record<string, string>): Promise<T> {
    const res = await fetch('/bff/realtime', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        cache: 'no-store',
        credentials: 'same-origin',
    });
    // Signed out: the proxy sends the request to the sign-in page.
    if (res.redirected) throw new UnauthorizedError('signed out');
    let out: BffResult<T>;
    try {
        out = (await res.json()) as BffResult<T>;
    } catch {
        throw new Error(`realtime: HTTP ${res.status}`);
    }
    if (out.ok) return out.data;
    if (UNAUTHORIZED.has(out.code) || res.status === 401) {
        throw new UnauthorizedError(out.message);
    }
    throw new Error(out.message);
}

const connectionToken = () =>
    bff<{ token: string; channelPrefix: string }>({ op: 'connection' });
const subscriptionToken = (channel: string) =>
    bff<string>({ op: 'subscription', channel });
const syncChannel = (channel: string, since: string) =>
    bff<Schemas['RealtimeSync']>({ op: 'sync', channel, since });

/**
 * Groups bursts of events (or reconnects) into one page refresh. With
 * `every`, a steady stream of events refreshes at most that often.
 */
function debounce(fn: () => void, ms: number, every = 0) {
    let t: ReturnType<typeof setTimeout> | undefined;
    let last = 0;
    const run = () => {
        clearTimeout(t);
        const wait = Math.max(ms, last + every - Date.now());
        t = setTimeout(() => {
            last = Date.now();
            fn();
        }, wait);
    };
    run.cancel = () => clearTimeout(t);
    return run;
}

/**
 * One Centrifugo connection for the whole panel (the platform admin panel
 * has its own, with the platform's channels subscribed server-side; its
 * /bff/realtime is app/platform-admin/bff/realtime). It connects through the
 * same origin (`/connection/websocket`, routed by Caddy), subscribes to the
 * given channels with recovery, and reconnects by itself with backoff, for
 * example after Centrifugo restarts. Pages name channels without their
 * workspace (`inbox:all`); on the wire every channel carries the
 * workspace's prefix from the connection token (`tenant:<id>:inbox:all`),
 * added here on subscribe and removed before events reach listeners.
 * Copies of an event (same `id`) are delivered once.
 *
 * Gaps are closed in three places:
 * - right after a channel's first subscription, snapshots of what changed
 *   since the page was rendered (GET /realtime/sync) arrive as ordinary
 *   events (`synced: true`): events published between the render and the
 *   subscription are never lost;
 * - whenever missed events could not be recovered after a reconnect, the
 *   channel is re-synced the same way, then RESYNCED; after a long gap, or
 *   when too much changed, the current page is re-rendered instead;
 * - the connection follows the session: `identity` (workspace and user)
 *   restarts it, and a refreshed token of another workspace (the session
 *   was replaced at the shared app host) starts it over, so no
 *   subscription to the previous workspace's channels survives a switch.
 */
export function RealtimeProvider({
    channels,
    identity = '',
    enabled = true,
    children,
}: {
    channels: string[];
    /** `<workspace>:<user>`: a change starts a new connection. */
    identity?: string;
    /** False while the session may not use the API (pending 2FA set-up). */
    enabled?: boolean;
    children: React.ReactNode;
}) {
    const router = useRouter();
    const listeners = useRef(new Set<Listener>());
    const announced = useRef(new Set<string>());
    const stateListeners = useRef(new Set<() => void>());
    const state = useRef<RealtimeState>('connecting');
    const key = channels.join(',');
    // Bumped to start over (the session now belongs to another workspace).
    const [generation, setGeneration] = useState(0);
    // Channels pages subscribe to while they are open (a conversation's own
    // channel), counted so two watchers share one subscription, with the
    // moment each was first watched (the page's data is about that old).
    const watched = useRef(new Map<string, number>());
    const watchedAt = useRef(new Map<string, number>());
    const attach = useRef<((channel: string) => void) | null>(null);
    const detach = useRef<((channel: string) => void) | null>(null);

    const [ctx] = useState<Ctx>(() => ({
        subscribe: (fn) => {
            listeners.current.add(fn);
            return () => listeners.current.delete(fn);
        },
        announced: () => [...announced.current],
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
        const setState = (s: RealtimeState) => {
            state.current = s;
            stateListeners.current.forEach((fn) => fn());
        };
        if (!enabled) {
            setState('disconnected');
            return;
        }
        // The page this connection serves was rendered from the API about
        // when the browser started loading it (a later start of the effect,
        // after a workspace switch, renders anew).
        const renderedAt =
            generation === 0 && performance.timeOrigin
                ? performance.timeOrigin
                : Date.now();
        let cancelled = false;
        let client: Centrifuge | null = null;
        let heartbeat: ReturnType<typeof setInterval> | undefined;
        let retry: ReturnType<typeof setTimeout> | undefined;
        // The workspace's channel prefix, from the first connection token.
        let prefix = '';
        const toWire = (channel: string) => prefix + channel;
        // Channels of another prefix are dropped (none are granted).
        const toLogical = (wire: string) => {
            if (!prefix) return wire;
            return wire.startsWith(prefix) ? wire.slice(prefix.length) : null;
        };
        const dedupe = new EventDeduper(2000);
        const positions = new ChannelPositions();
        const emit = (channel: string, data: unknown) => {
            if (cancelled || !data || typeof data !== 'object') return;
            const event = data as RealtimeEvent;
            // One event published to several channels (inbox:all and the
            // assignee's personal channel) arrives once.
            if (dedupe.seen(event.id)) return;
            announced.current.add(channel);
            listeners.current.forEach((fn) => fn(channel, event));
        };
        const reload = debounce(() => router.refresh(), 300);
        // Snapshots of what channel announced since `since`, as events;
        // reloads the page when that is more than a re-sync returns.
        const fetchSince = async (channel: string, since: string) => {
            const res = await syncChannel(toWire(channel), since).catch(
                () => null,
            );
            if (cancelled) return false;
            if (!res || res.has_more) {
                reload();
                return false;
            }
            for (const e of res.events) emit(channel, { ...e, synced: true });
            return res.events.length > 0;
        };
        // After a reconnect the server replays what was missed; when it
        // cannot (history expired, Centrifugo restarted), fetch the current
        // state of what the channel announces since it was last current,
        // and reload the page only when that is too much or too long ago.
        const resync = async (channel: string, last: Position | undefined) => {
            // Hints (the operations center, support tickets) are not
            // replayed: their pages read everything again on RESYNCED.
            if (isHintChannel(channel)) {
                return emit(channel, { type: RESYNCED, v: 1, synced: true });
            }
            if (!isSyncable(channel)) return;
            const plan = planResync(last, Date.now());
            if (plan.kind === 'reload') return reload();
            await fetchSince(channel, plan.since);
            emit(channel, { type: RESYNCED, v: 1, synced: true });
        };
        // The first subscription of a channel: what changed between the
        // page's render and now (sync-after-subscribe).
        const catchUp = (channel: string) => {
            // No snapshots to fetch: the page showing tickets reads again.
            if (channel === SUPPORT_CHANNEL) {
                return emit(channel, { type: RESYNCED, v: 1, synced: true });
            }
            if (!isSyncable(channel)) return;
            const plan = planCatchUp(
                watchedAt.current.get(channel) ?? renderedAt,
                Date.now(),
            );
            if (plan.kind === 'reload') return reload();
            void fetchSince(channel, plan.since);
        };
        // Wire names in, logical names out: listeners and positions only
        // ever see channels without the workspace prefix.
        const onSubscribed = (c: {
            channel: string;
            wasRecovering: boolean;
            recovered: boolean;
            streamPosition?: { offset: number; epoch: string };
        }) => {
            const channel = toLogical(c.channel);
            if (channel === null) return;
            const last = positions.get(channel);
            if (!last) catchUp(channel);
            else if (c.wasRecovering && !c.recovered) {
                void resync(channel, last);
            }
            positions.mark(channel, Date.now(), c.streamPosition);
        };
        const onPublication = (c: {
            channel: string;
            data: unknown;
            offset?: number;
        }) => {
            const channel = toLogical(c.channel);
            if (channel === null) return;
            positions.mark(channel, Date.now(), { offset: c.offset });
            emit(channel, c.data);
        };
        // A token of another workspace: this connection is over.
        const startOver = () => {
            if (cancelled) return;
            cancelled = true;
            setGeneration((g) => g + 1);
        };

        const start = (first: { token: string; channelPrefix: string }) => {
            prefix = first.channelPrefix;
            const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
            const c = new Centrifuge(
                `${proto}://${window.location.host}/connection/websocket`,
                {
                    token: first.token,
                    getToken: () =>
                        connectionToken().then((t) => {
                            if (!sameWorkspace(prefix, t.channelPrefix)) {
                                startOver();
                                throw new UnauthorizedError(
                                    'the session moved to another workspace',
                                );
                            }
                            return t.token;
                        }),
                    name: 'messora-panel',
                    maxReconnectDelay: 10_000,
                },
            );
            client = c;
            const serverChannels = new Set<string>();
            c.on('connecting', () => setState('connecting'));
            c.on('connected', () => setState('connected'));
            c.on('disconnected', () => setState('disconnected'));
            // Server-side subscriptions: the personal channel, the user's
            // notifications and the workspace's notices.
            c.on('publication', onPublication);
            c.on('subscribed', (ctx) => {
                const channel = toLogical(ctx.channel);
                if (channel !== null) serverChannels.add(channel);
                onSubscribed(ctx);
            });

            const fixed = new Set(key ? key.split(',') : []);
            const subscribeTo = (channel: string) => {
                if (c.getSubscription(toWire(channel))) return;
                const sub = c.newSubscription(toWire(channel), {
                    getToken: (ctx) => subscriptionToken(ctx.channel),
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
                const sub = c.getSubscription(toWire(channel));
                if (!sub) return;
                sub.unsubscribe();
                c.removeSubscription(sub);
                // A later watch starts with a fresh catch-up.
                positions.forget(channel);
            };
            // While connected, every subscribed channel is current. Timers
            // stop while the device sleeps, so the last mark bounds what
            // was missed.
            heartbeat = setInterval(() => {
                if (c.state !== 'connected') return;
                const now = Date.now();
                serverChannels.forEach((ch) => positions.mark(ch, now));
                for (const sub of Object.values(c.subscriptions())) {
                    const ch = toLogical(sub.channel);
                    if (sub.state === 'subscribed' && ch !== null)
                        positions.mark(ch, now);
                }
            }, 30_000);
            c.connect();
        };
        // The first token also names the workspace's channel prefix, so it
        // is fetched before the client subscribes to anything; a failure
        // that retrying can fix is retried with a growing delay.
        const connect = (attempt: number) => {
            connectionToken()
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
        // Back from sleep or offline: reconnect now instead of waiting for
        // the SDK's next backoff step (it may be up to 10 s away).
        const wake = () => {
            if (document.visibilityState === 'hidden') return;
            if (client && client.state === 'disconnected') client.connect();
        };
        window.addEventListener('online', wake);
        document.addEventListener('visibilitychange', wake);
        connect(0);
        return () => {
            cancelled = true;
            attach.current = null;
            detach.current = null;
            window.removeEventListener('online', wake);
            document.removeEventListener('visibilitychange', wake);
            clearTimeout(retry);
            clearInterval(heartbeat);
            reload.cancel();
            if (client) {
                client.disconnect();
                for (const sub of Object.values(client.subscriptions())) {
                    client.removeSubscription(sub);
                }
            }
        };
    }, [enabled, key, identity, generation, router]);

    return (
        <RealtimeContext.Provider value={ctx}>
            {children}
        </RealtimeContext.Provider>
    );
}

function useCtx(): Ctx {
    const ctx = useContext(RealtimeContext);
    if (!ctx) throw new Error('realtime hooks need a RealtimeProvider');
    return ctx;
}

const noStore = () => () => {};

/**
 * Whether the component's first render took over the server's HTML. A page
 * opened by navigating in the panel was rendered just now instead.
 */
function useHydrated(): boolean {
    const hydrating = useSyncExternalStore(
        noStore,
        () => false,
        () => true,
    );
    const [first] = useState(hydrating);
    return first;
}

/**
 * Calls fn for every event the panel receives. A page behind a loading
 * state (loading.tsx) hydrates after the layout, on a slow device after the
 * channels are subscribed: what was announced in between is made up for with
 * one RESYNCED per channel, because the server's HTML may be older.
 */
export function useRealtimeEvents(fn: Listener) {
    const { subscribe, announced } = useCtx();
    const ref = useRef(fn);
    const hydrated = useHydrated();
    const late = useRef(hydrated);
    useEffect(() => {
        ref.current = fn;
    });
    useEffect(() => {
        const stop = subscribe((c, e) => ref.current(c, e));
        if (late.current) {
            late.current = false;
            for (const c of announced()) {
                ref.current(c, { type: RESYNCED, v: 1, synced: true });
            }
        }
        return stop;
    }, [subscribe, announced]);
}

/** Subscribes to channel while the calling component is mounted. */
export function useRealtimeChannel(channel: string | undefined) {
    const { watch } = useCtx();
    useEffect(() => (channel ? watch(channel) : undefined), [channel, watch]);
}

/** The connection state, for status indicators. */
export function useRealtimeState(): RealtimeState {
    const { getState, onState } = useCtx();
    return useSyncExternalStore(onState, getState, () => 'connecting');
}

/** A page refresh that groups calls within `ms` into one. */
export function useDebouncedRefresh(ms = 500, every = 0): () => void {
    const router = useRouter();
    const [refresh] = useState(() =>
        debounce(() => router.refresh(), ms, every),
    );
    useEffect(() => () => refresh.cancel(), [refresh]);
    return refresh;
}

/**
 * Re-renders the current page when a matching event arrives on one of the
 * channels, so server components show new data without polling. A re-sync
 * of a channel (RESYNCED) counts as a match.
 */
export function RealtimeRefresh({
    channel,
    types,
}: {
    channel: string | string[];
    types?: string[];
}) {
    const refresh = useDebouncedRefresh();
    useRealtimeEvents((c, e) => {
        const match = Array.isArray(channel)
            ? channel.includes(c)
            : c === channel;
        if (
            match &&
            (!types || types.includes(e.type) || e.type === RESYNCED)
        ) {
            refresh();
        }
    });
    return null;
}
