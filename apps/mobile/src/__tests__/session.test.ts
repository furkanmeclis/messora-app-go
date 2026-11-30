import { createApiClient } from '@/api/client';
import { ApiError } from '@/api/errors';
import { SessionManager, type SessionDeps } from '@/auth/session';
import type { StoredSession } from '@/auth/token-store';

const NOW = Date.parse('2026-11-29T12:00:00Z');

function payload(n: number, expiresIn = 3600_000) {
    return {
        access_token: `msa_${n}`,
        access_expires_at: new Date(NOW + expiresIn).toISOString(),
        refresh_token: `msf_t_${n}_xxxxxxxxxxxxxxxxxxxx`,
        refresh_expires_at: new Date(NOW + 30 * 86_400_000).toISOString(),
        session_id: 's1',
        device_id: 'd1',
    };
}

function setup(initial: StoredSession | null) {
    const store = new Map<string, StoredSession>();
    if (initial) store.set('ws', initial);
    let n = 1;
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => {
        release = r;
    });
    const refresh = jest.fn(async () => {
        await gate;
        return payload(++n);
    });
    const deps: SessionDeps = {
        read: async (id) => store.get(id) ?? null,
        write: async (id, s) => {
            store.set(id, s);
        },
        clear: async (id) => {
            store.delete(id);
        },
        refresh,
        installationId: async () => 'msi_installation_0001',
        now: () => NOW,
    };
    return { manager: new SessionManager(deps), store, refresh, release };
}

const expired: StoredSession = {
    origin: 'https://app.messora.tech',
    accessToken: 'msa_1',
    refreshToken: 'msf_t_1_xxxxxxxxxxxxxxxxxxxx',
    expiresAt: new Date(NOW + 10_000).toISOString(),
};

describe('single-flight refresh', () => {
    it('shares one refresh between concurrent callers', async () => {
        const { manager, refresh, release } = setup(expired);
        const calls = Promise.all([
            manager.accessToken('ws'),
            manager.accessToken('ws'),
            manager.accessToken('ws'),
            manager.refresh('ws').then((s) => s.accessToken),
        ]);
        // Let every caller reach the in-flight refresh first.
        await new Promise((r) => setTimeout(r, 0));
        expect(manager.pending).toBe(1);
        release();
        expect(await calls).toEqual(['msa_2', 'msa_2', 'msa_2', 'msa_2']);
        expect(refresh).toHaveBeenCalledTimes(1);
        expect(refresh).toHaveBeenCalledWith(
            'https://app.messora.tech',
            'msf_t_1_xxxxxxxxxxxxxxxxxxxx',
            'msi_installation_0001',
        );
        expect(manager.pending).toBe(0);
    });

    it('keeps a token that is not about to expire', async () => {
        const { manager, refresh } = setup({
            ...expired,
            expiresAt: new Date(NOW + 30 * 60_000).toISOString(),
        });
        expect(await manager.accessToken('ws')).toBe('msa_1');
        expect(refresh).not.toHaveBeenCalled();
    });

    it('does not refresh again when another caller already replaced the token', async () => {
        const { manager, store, refresh } = setup({
            ...expired,
            accessToken: 'msa_9',
            expiresAt: new Date(NOW + 30 * 60_000).toISOString(),
        });
        expect(await manager.renewAfterExpiry('ws', 'msa_1')).toBe('msa_9');
        expect(refresh).not.toHaveBeenCalled();
        expect(store.get('ws')?.accessToken).toBe('msa_9');
    });

    it('signs out on REFRESH_INVALID and keeps the session on network errors', async () => {
        const { manager, store, refresh, release } = setup(expired);
        release();
        const out = jest.fn();
        manager.onSignedOut(out);
        refresh.mockRejectedValueOnce(new TypeError('Network request failed'));
        await expect(manager.refresh('ws')).rejects.toBeInstanceOf(TypeError);
        expect(store.has('ws')).toBe(true);
        expect(out).not.toHaveBeenCalled();

        refresh.mockRejectedValueOnce(
            new ApiError(401, 'REFRESH_INVALID', 'ended'),
        );
        await expect(manager.refresh('ws')).rejects.toBeInstanceOf(ApiError);
        expect(store.has('ws')).toBe(false);
        expect(out).toHaveBeenCalledWith('ws', 'refresh_invalid');
    });
});

describe('api client and expired access tokens', () => {
    it('refreshes once and retries the request after ACCESS_TOKEN_EXPIRED', async () => {
        const { manager, release } = setup({
            ...expired,
            expiresAt: new Date(NOW + 30 * 60_000).toISOString(),
        });
        release();
        const seen: string[] = [];
        const fetch = jest.fn(async (req: Request) => {
            const auth = req.headers.get('Authorization') ?? '';
            seen.push(auth);
            if (auth === 'Bearer msa_1')
                return new Response(
                    JSON.stringify({
                        error: { code: 'ACCESS_TOKEN_EXPIRED', message: 'x' },
                    }),
                    {
                        status: 401,
                        headers: { 'Content-Type': 'application/json' },
                    },
                );
            return new Response(JSON.stringify({ data: { ok: true } }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            });
        }) as unknown as typeof globalThis.fetch;
        const client = createApiClient({
            origin: 'https://app.messora.tech',
            sessionId: 'ws',
            fetch,
            manager,
        });
        const res = await client.GET('/me');
        expect(res.response.status).toBe(200);
        expect(seen).toEqual(['Bearer msa_1', 'Bearer msa_2']);
    });
});
