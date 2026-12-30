import 'server-only';

import { headers } from 'next/headers';
import { serverConfig } from './config';
import {
    getDeviceToken,
    getPlatformToken,
    getSessionToken,
    setDeviceToken,
} from './session';
import { meCache, meKey } from './me-cache';
import {
    forwardHost,
    requestHost,
    WORKSPACE_HEADER,
    workspaceId,
} from './tenant-host';
import { rateLimitDigest } from '@/lib/rate-limit';
import type { ApiErrorBody } from '@/lib/types';

/** The browser's device cookie, sent along and stored (docs/SIGN_IN.md). */
const DEVICE_HEADER = 'X-Messora-Device';

export class ApiError extends Error {
    digest?: string;
    constructor(
        readonly status: number,
        readonly code: string,
        message: string,
        readonly requestId: string,
        readonly details: ApiErrorBody['details'] = [],
        readonly retryAfter?: number,
        /** A Meta refusal explained in plain language, in Options.locale. */
        readonly explanation?: ApiErrorBody['explanation'],
        /** The answer that came in between (CONVERSATION_ADVANCED). */
        readonly advanced?: ApiErrorBody['advanced'],
    ) {
        super(message);
        this.name = 'ApiError';
        // What the browser learns of a page that failed to render.
        if (status === 429)
            this.digest = rateLimitDigest(retryAfter, requestId);
    }

    /** Plain object safe to return from a Server Action. */
    toJSON() {
        return {
            status: this.status,
            code: this.code,
            message: this.message,
            requestId: this.requestId,
            details: this.details,
            retryAfter: this.retryAfter,
            explanation: this.explanation,
            advanced: this.advanced,
        };
    }
}

type Envelope<T> = {
    data: T;
    meta: { request_id: string; next_cursor?: string; total?: number };
};
type ErrorEnvelope = { error: ApiErrorBody; meta: { request_id: string } };

export type ApiResult<T> = {
    data: T;
    /** The HTTP status (a create that found the item answers 200, not 201). */
    status?: number;
    requestId: string;
    nextCursor?: string;
    /** Matching items, for paged lists. */
    total?: number;
    /** Totals some lists send next to data (e.g. MCP connections). */
    summary?: unknown;
};

type Options = {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    /**
     * Defaults to the signed-in user's session; 'platform' sends the
     * platform admin's session (admin host only).
     */
    auth?: 'session' | 'none' | 'platform';
    /** A session token to use instead of the cookie (right after sign-in). */
    token?: string;
    idempotencyKey?: string;
    /**
     * The reader's language: the API writes explanations of Meta errors in
     * it (Accept-Language). Without it the API answers in Turkish.
     */
    locale?: string;
    timeoutMs?: number;
    /** The browser's own request: its end ends this one (and its retries). */
    signal?: AbortSignal;
    /** false: a refusal (429) is not tried again here; the browser waits. */
    patient?: boolean;
    /**
     * The workspace a link names (`?workspace=<id>`), for calls without a
     * session at the shared app host: reset, invitation, hand-over and
     * confirmation tokens live in that workspace.
     */
    workspace?: string;
    /**
     * A Cloudflare Turnstile token, forwarded to the API as the
     * `Cf-Turnstile-Response` header on the sign-up and password-reset
     * endpoints. Empty or omitted sends no header.
     */
    captcha?: string;
};

/**
 * Calls the Go API over the internal network. Every call carries the panel
 * secret, the host the browser opened (the API serves the tenant of that
 * host), the user's session (unless `auth: 'none'`), the browser's address
 * and user agent (for audit logs and rate limits) and a request ID that
 * appears in both services' logs.
 */
export async function api<T>(
    path: string,
    o: Options = {},
): Promise<ApiResult<T>> {
    const { apiInternalUrl, bffSharedSecret } = serverConfig();
    const requestId = crypto.randomUUID();
    const incoming = await headers();
    const h = new Headers({
        Accept: 'application/json',
        'X-Messora-BFF': bffSharedSecret,
        'X-Request-ID': requestId,
    });
    forwardHost(incoming, h);
    const xff = incoming.get('x-forwarded-for');
    if (xff) h.set('X-Forwarded-For', xff.split(',').pop()!.trim());
    const ua = incoming.get('user-agent');
    if (ua) h.set('User-Agent', ua.slice(0, 512));
    let staleMe: string | undefined;
    if (o.auth !== 'none') {
        const token =
            o.token ??
            (o.auth === 'platform'
                ? await getPlatformToken()
                : await getSessionToken());
        if (token) h.set('Authorization', `Bearer ${token}`);
        // Whatever the panel changes for a session (profile, language,
        // 2FA, roles, settings) may change its /me: read it fresh next time.
        // Dropped before and after the call, so a /me read racing with the
        // change cannot keep the old value either.
        if (token && o.auth !== 'platform' && (o.method ?? 'GET') !== 'GET') {
            staleMe = meKey(token, requestHost(incoming));
            meCache.invalidate(staleMe);
        }
    }
    if (o.body !== undefined) h.set('Content-Type', 'application/json');
    if (o.idempotencyKey) h.set('Idempotency-Key', o.idempotencyKey);
    if (o.locale) h.set('Accept-Language', o.locale);
    if (o.captcha) h.set('Cf-Turnstile-Response', o.captcha);
    const workspace = workspaceId(o.workspace);
    if (workspace) h.set(WORKSPACE_HEADER, workspace);
    if (o.auth !== 'platform') {
        const device = await getDeviceToken();
        if (device) h.set(DEVICE_HEADER, device);
    }

    let res: Response;
    try {
        const send = () =>
            fetch(`${apiInternalUrl}/api/v1${path}`, {
                method: o.method ?? 'GET',
                headers: h,
                body: o.body === undefined ? undefined : JSON.stringify(o.body),
                cache: 'no-store',
                signal: o.signal
                    ? AbortSignal.any([
                          o.signal,
                          AbortSignal.timeout(o.timeoutMs ?? 15_000),
                      ])
                    : AbortSignal.timeout(o.timeoutMs ?? 15_000),
            });
        res = await send();
        // A server render must not fail (React #441 in production: "An
        // error occurred in the Server Components render") because a
        // burst of renders briefly used up the session's request budget.
        // A read that would be allowed again within two seconds is tried
        // again. The reads of one page share the budget as it refills, so
        // one more try is not enough for all of them: each waits a little
        // longer, and not at the same moment as the others. Anything
        // longer (or any write) reaches the caller as 429.
        for (let tries = 1; tries <= 4; tries++) {
            const wait = Number(res.headers.get('retry-after'));
            if (
                res.status !== 429 ||
                o.patient === false ||
                (o.method ?? 'GET') !== 'GET' ||
                !(wait > 0 && wait <= 2)
            )
                break;
            await res.body?.cancel();
            const ms = wait * 1000 * tries * (0.5 + Math.random() / 2);
            await new Promise((r) => setTimeout(r, ms));
            // Nobody waits any more: fetch throws at once.
            res = await send();
        }
    } catch {
        if (staleMe) meCache.invalidate(staleMe);
        throw new ApiError(
            503,
            'API_UNREACHABLE',
            'The Messora API is not reachable. Try again in a moment.',
            requestId,
        );
    }
    if (staleMe) meCache.invalidate(staleMe);
    // Only sign-ins answer with it: actions and route handlers, which may
    // set cookies.
    const device = res.headers.get(DEVICE_HEADER);
    if (device && o.auth !== 'platform') await setDeviceToken(device);
    // 204 has no body; 202 may (e.g. a queued message or import).
    if (
        res.status === 204 ||
        (res.status === 202 && res.headers.get('content-length') === '0')
    ) {
        return { data: undefined as T, requestId };
    }
    const body = (await res.json().catch(() => null)) as
        Envelope<T> | ErrorEnvelope | null;
    if (!res.ok || !body || 'error' in body) {
        const err = body && 'error' in body ? body.error : undefined;
        const retry = Number(res.headers.get('retry-after'));
        throw new ApiError(
            res.status,
            err?.code ?? 'UNEXPECTED_RESPONSE',
            err?.message ?? `Unexpected response (${res.status})`,
            body?.meta?.request_id ?? requestId,
            err?.details ?? [],
            Number.isFinite(retry) && retry > 0 ? retry : undefined,
            err?.explanation,
            err?.advanced,
        );
    }
    return {
        data: body.data,
        status: res.status,
        requestId: body.meta.request_id,
        nextCursor: body.meta.next_cursor,
        total: body.meta.total,
        summary: (body as { summary?: unknown }).summary,
    };
}
