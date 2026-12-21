import { fetch as expoFetch } from 'expo/fetch';

import { appVersionHeaders } from '@/api/app-version';
import { toApiError } from '@/api/errors';
import { apiBaseUrl } from '@/api/host';
import { sessions, type SessionManager } from '@/auth/session';

import { createUtf8Decoder, parseEvents, type RunEvent } from './logic';

export type StreamOptions = {
    origin: string;
    /** The workspace's session key (Workspace.id). */
    sessionId: string;
    /** API path below /api/v1, e.g. /assistant/threads/<id>/messages. */
    path: string;
    body: unknown;
    locale?: string;
    signal?: AbortSignal;
    onEvents: (events: RunEvent[]) => void;
    /** For tests. */
    fetch?: typeof expoFetch;
    manager?: SessionManager;
};

type StreamResponse = Awaited<ReturnType<typeof expoFetch>>;

/**
 * POSTs to one of the assistant's streaming operations and hands every
 * server-sent event to onEvents as it arrives. React Native's own fetch
 * cannot read a response body as a stream, so this uses expo/fetch, whose
 * body is a ReadableStream. The bearer token comes from the session
 * manager; after `401 ACCESS_TOKEN_EXPIRED` it refreshes and retries once.
 * An answer that is not an event stream (an error before the run starts)
 * throws an ApiError. Aborting the signal closes the connection: the API
 * cancels the run and keeps what was produced.
 */
export async function streamAssistant({
    origin,
    sessionId,
    path,
    body,
    locale,
    signal,
    onEvents,
    fetch: doFetch = expoFetch,
    manager = sessions,
}: StreamOptions): Promise<void> {
    const url = `${apiBaseUrl(origin)}${path}`;
    const send = (token: string | null) =>
        doFetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'text/event-stream',
                ...appVersionHeaders(),
                ...(locale ? { 'Accept-Language': locale } : {}),
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify(body),
            signal,
        });
    const token = await manager.accessToken(sessionId);
    let res: StreamResponse = await send(token);
    if (res.status === 401 && token) {
        const err = (await res.json().catch(() => undefined)) as
            { error?: { code?: string } } | undefined;
        if (err?.error?.code !== 'ACCESS_TOKEN_EXPIRED')
            throw toApiError(401, err);
        const fresh = await manager.renewAfterExpiry(sessionId, token);
        if (!fresh) throw toApiError(401, err);
        res = await send(fresh);
    }
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !type.startsWith('text/event-stream') || !res.body) {
        const err = await res.json().catch(() => undefined);
        throw toApiError(res.status, err);
    }
    const reader = res.body.getReader();
    const decode = createUtf8Decoder();
    let buf = '';
    for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value) continue;
        buf += decode(value);
        const { events, rest } = parseEvents(buf);
        buf = rest;
        if (events.length) onEvents(events);
    }
    // A last event without its blank line.
    const { events } = parseEvents(buf + '\n\n');
    if (events.length) onEvents(events);
}
