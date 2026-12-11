import createClient, { type Middleware } from 'openapi-fetch';

import { sessions, type SessionManager } from '@/auth/session';

import { APP_VERSION_HEADER, appVersionHeaderValue } from './app-version';
import { ApiError, toApiError } from './errors';
import { apiBaseUrl } from './host';
import type { components, paths } from './schema.gen';

export type { components, paths };
export type Schemas = components['schemas'];
export { ApiError, toApiError };

export type ClientOptions = {
    /** Workspace origin chosen at sign-in ("https://acme.messora.tech"). */
    origin: string;
    /**
     * The workspace's session key (see Workspace.id). Without it, requests
     * go out unauthenticated (public endpoints, sign-in).
     */
    sessionId?: string;
    /** Accept-Language for server-rendered texts (e-mail previews, errors). */
    locale?: string;
    fetch?: typeof globalThis.fetch;
    /** For tests: another session manager. */
    manager?: SessionManager;
};

/**
 * A typed client for one workspace, generated from apps/mobile/openapi.yaml.
 * Adds the workspace's bearer token to every request (refreshing it first
 * when it is about to expire) and retries once after a refresh when the
 * API answers 401 ACCESS_TOKEN_EXPIRED.
 */
export function createApiClient({
    origin,
    sessionId,
    locale,
    fetch: customFetch,
    manager = sessions,
}: ClientOptions) {
    const doFetch = customFetch ?? ((r: Request) => globalThis.fetch(r));
    const client = createClient<paths>({
        baseUrl: apiBaseUrl(origin),
        fetch: doFetch,
        headers: { Accept: 'application/json' },
    });
    // A copy of each request, so it can be sent again after a refresh.
    const copies = new Map<string, Request>();
    const auth: Middleware = {
        async onRequest({ request, id }) {
            if (locale) request.headers.set('Accept-Language', locale);
            const version = appVersionHeaderValue();
            if (version) request.headers.set(APP_VERSION_HEADER, version);
            if (sessionId && !request.headers.has('Authorization')) {
                const token = await manager.accessToken(sessionId);
                if (token)
                    request.headers.set('Authorization', `Bearer ${token}`);
            }
            if (sessionId) copies.set(id, request.clone());
            return request;
        },
        async onResponse({ response, id }) {
            const copy = copies.get(id);
            copies.delete(id);
            if (!sessionId || !copy || response.status !== 401) return;
            const body = (await response
                .clone()
                .json()
                .catch(() => undefined)) as
                { error?: { code?: string } } | undefined;
            if (body?.error?.code !== 'ACCESS_TOKEN_EXPIRED') {
                if (
                    body?.error?.code === 'SESSION_INVALID' ||
                    body?.error?.code === 'UNAUTHORIZED'
                ) {
                    await manager.signOut(sessionId, 'refresh_invalid');
                }
                return;
            }
            const used = (copy.headers.get('Authorization') ?? '').replace(
                /^Bearer /,
                '',
            );
            const token = await manager.renewAfterExpiry(sessionId, used);
            if (!token) return;
            copy.headers.set('Authorization', `Bearer ${token}`);
            return doFetch(copy);
        },
        onError({ id }) {
            copies.delete(id);
        },
    };
    client.use(auth);
    return client;
}

export type ApiClient = ReturnType<typeof createApiClient>;

/** Unwraps `{ data, error, response }`, throwing ApiError on failure. */
export async function unwrap<T>(
    call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
    const { data, error, response } = await call;
    if (error !== undefined || !response.ok)
        throw toApiError(response.status, error);
    return data as T;
}

/** For calls answered with 204 or an empty body. */
export async function unwrapEmpty(
    call: Promise<{ error?: unknown; response: Response }>,
): Promise<void> {
    const { error, response } = await call;
    if (!response.ok) throw toApiError(response.status, error);
}
