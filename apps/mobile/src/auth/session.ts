import { appVersionHeaders } from '@/api/app-version';
import { ApiError, toApiError } from '@/api/errors';

import { installationId } from './device';

import {
    clearSession,
    readSession,
    toStoredSession,
    writeSession,
    type SessionPayload,
    type StoredSession,
} from './token-store';

/**
 * Access tokens are refreshed this long before `access_expires_at`, so a
 * request never leaves with a token that expires on the way.
 */
export const REFRESH_SKEW_MS = 60_000;

export type SignOutReason = 'refresh_invalid' | 'signed_out';

export type SessionDeps = {
    read: (id: string) => Promise<StoredSession | null>;
    write: (id: string, s: StoredSession) => Promise<void>;
    clear: (id: string) => Promise<void>;
    /** POST /mobile/auth/refresh at origin; throws ApiError on refusal. */
    refresh: (
        origin: string,
        refreshToken: string,
        installationId: string,
    ) => Promise<SessionPayload>;
    installationId: () => Promise<string>;
    now: () => number;
};

/** Refusals after which the session is over (anything else is retried). */
const FATAL = new Set(['REFRESH_INVALID', 'SESSION_INVALID', 'UNAUTHORIZED']);

export function isFatalRefreshError(err: unknown): boolean {
    return (
        err instanceof ApiError &&
        (FATAL.has(err.code) || (err.status === 401 && err.code !== 'http_401'))
    );
}

/**
 * Owns every workspace session of the app. Refreshes are single-flight per
 * workspace: concurrent callers share one in-flight refresh, because two
 * refreshes with the same token look like token reuse to the API (it has a
 * 10-second grace window as a safety net, not as the design).
 */
export class SessionManager {
    private readonly inflight = new Map<string, Promise<StoredSession>>();
    private readonly listeners = new Set<
        (id: string, reason: SignOutReason) => void
    >();

    constructor(private readonly deps: SessionDeps) {}

    /** Number of refreshes in flight (tests). */
    get pending(): number {
        return this.inflight.size;
    }

    onSignedOut(fn: (id: string, reason: SignOutReason) => void) {
        this.listeners.add(fn);
        return () => {
            this.listeners.delete(fn);
        };
    }

    async save(id: string, payload: SessionPayload, origin: string) {
        await this.deps.write(id, toStoredSession(payload, origin));
    }

    read(id: string) {
        return this.deps.read(id);
    }

    /**
     * A usable access token for the workspace: the stored one, or a fresh
     * one when it expires within REFRESH_SKEW_MS. Null when signed out.
     */
    async accessToken(id: string): Promise<string | null> {
        const s = await this.deps.read(id);
        if (!s) return null;
        if (!this.expiresSoon(s)) return s.accessToken;
        const next = await this.refresh(id);
        return next.accessToken;
    }

    /**
     * Called after a 401 ACCESS_TOKEN_EXPIRED for a request sent with
     * `used`: when another caller already replaced that token, its
     * successor is returned without a second refresh.
     */
    async renewAfterExpiry(id: string, used: string): Promise<string | null> {
        const s = await this.deps.read(id);
        if (!s) return null;
        if (s.accessToken !== used && !this.expiresSoon(s))
            return s.accessToken;
        const next = await this.refresh(id);
        return next.accessToken;
    }

    /** One refresh per workspace at a time; later callers await the same. */
    refresh(id: string): Promise<StoredSession> {
        const running = this.inflight.get(id);
        if (running) return running;
        const p = this.doRefresh(id).finally(() => {
            this.inflight.delete(id);
        });
        this.inflight.set(id, p);
        return p;
    }

    /** Forgets the session locally (the API call is the caller's). */
    async signOut(id: string, reason: SignOutReason = 'signed_out') {
        await this.deps.clear(id).catch(() => undefined);
        this.listeners.forEach((fn) => fn(id, reason));
    }

    private expiresSoon(s: StoredSession): boolean {
        if (!s.expiresAt) return false;
        const at = Date.parse(s.expiresAt);
        return Number.isFinite(at) && at - this.deps.now() < REFRESH_SKEW_MS;
    }

    private async doRefresh(id: string): Promise<StoredSession> {
        const current = await this.deps.read(id);
        if (!current?.refreshToken || !current.origin) {
            await this.signOut(id, 'refresh_invalid');
            throw new ApiError(401, 'REFRESH_INVALID', 'Signed out');
        }
        try {
            const payload = await this.deps.refresh(
                current.origin,
                current.refreshToken,
                await this.deps.installationId(),
            );
            const next = toStoredSession(payload, current.origin);
            await this.deps.write(id, next);
            return next;
        } catch (err) {
            if (isFatalRefreshError(err)) {
                await this.signOut(id, 'refresh_invalid');
            }
            throw err;
        }
    }
}

async function refreshOverHttp(
    origin: string,
    refreshToken: string,
    installation: string,
): Promise<SessionPayload> {
    const res = await fetch(
        `${origin.replace(/\/$/, '')}/api/v1/mobile/auth/refresh`,
        {
            method: 'POST',
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                ...appVersionHeaders(),
            },
            body: JSON.stringify({
                refresh_token: refreshToken,
                installation_id: installation,
            }),
        },
    );
    const body = (await res.json().catch(() => undefined)) as
        { data?: SessionPayload } | undefined;
    if (!res.ok || !body?.data) {
        throw toApiError(res.status, body);
    }
    return body.data;
}

function defaultDeps(): SessionDeps {
    return {
        read: readSession,
        write: writeSession,
        clear: clearSession,
        refresh: refreshOverHttp,
        installationId,
        now: () => Date.now(),
    };
}

/** The app's session manager. */
export const sessions = new SessionManager(defaultDeps());
