import createClient, { type Middleware } from 'openapi-fetch';

import { readSession } from '@/auth/token-store';

import { apiBaseUrl } from './host';
import type { components, paths } from './schema.gen';

export type { components, paths };
export type Schemas = components['schemas'];

/** The API's error envelope (`{"error": {"code", "message"}}`). */
export class ApiError extends Error {
    constructor(
        readonly status: number,
        readonly code: string,
        message: string,
        readonly requestId?: string,
    ) {
        super(message);
        this.name = 'ApiError';
    }
}

export function toApiError(status: number, body: unknown): ApiError {
    const env = body as
        | {
              error?: { code?: string; message?: string };
              meta?: { request_id?: string };
          }
        | undefined;
    return new ApiError(
        status,
        env?.error?.code ?? 'http_' + status,
        env?.error?.message ?? `Request failed (${status})`,
        env?.meta?.request_id,
    );
}

export type ClientOptions = {
    /** Workspace origin chosen at sign-in ("https://acme.messora.tech"). */
    origin: string;
    /** Workspace host, the key of its stored session. */
    host: string;
    /** Accept-Language for server-rendered texts (e-mail previews, errors). */
    locale?: string;
    fetch?: typeof globalThis.fetch;
};

/**
 * A typed client for one workspace, generated from mobile/openapi.yaml.
 * Adds the workspace's bearer token from secure storage to every request.
 */
export function createApiClient({
    origin,
    host,
    locale,
    fetch,
}: ClientOptions) {
    const client = createClient<paths>({
        baseUrl: apiBaseUrl(origin),
        fetch,
        headers: { Accept: 'application/json' },
    });
    const auth: Middleware = {
        async onRequest({ request }) {
            if (locale) request.headers.set('Accept-Language', locale);
            const session = await readSession(host);
            if (session && !request.headers.has('Authorization')) {
                request.headers.set(
                    'Authorization',
                    `Bearer ${session.accessToken}`,
                );
            }
            return request;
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
