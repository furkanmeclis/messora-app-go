import * as SecureStore from 'expo-secure-store';

import { ApiError, createApiClient, unwrap } from '@/api/client';
import { apiBaseUrl, parseWorkspaceHost } from '@/api/host';
import {
    clearSession,
    readSession,
    sessionKey,
    writeSession,
} from '@/auth/token-store';
import { verifyWorkspaceHost } from '@/workspace/verify';

describe('workspace hosts', () => {
    it.each([
        ['app.messora.tech', 'https://app.messora.tech'],
        ['  Acme.Messora.TECH/inbox?x=1 ', 'https://acme.messora.tech'],
        ['https://destek.acme.com.tr', 'https://destek.acme.com.tr'],
        ['panel.acme.com:8443', 'https://panel.acme.com:8443'],
    ])('%s → %s', (input, origin) => {
        expect(parseWorkspaceHost(input)?.origin).toBe(origin);
    });

    it.each([
        '',
        'messora',
        'ftp://app.messora.tech',
        'http://app.messora.tech',
        'user@app.messora.tech',
        '-bad.messora.tech',
        '1.2.3.4',
        'app.messora.tech:99999',
        'localhost:8080',
    ])('rejects %s', (input) => {
        expect(parseWorkspaceHost(input)).toBeNull();
    });

    it('allows development hosts over HTTP only when asked', () => {
        expect(
            parseWorkspaceHost('localhost:8080', { allowInsecure: true })
                ?.origin,
        ).toBe('http://localhost:8080');
        expect(
            parseWorkspaceHost('10.0.2.2', { allowInsecure: true })?.origin,
        ).toBe('http://10.0.2.2');
        expect(
            parseWorkspaceHost('http://app.messora.tech', {
                allowInsecure: true,
            }),
        ).toBeNull();
    });

    it('builds the API base URL', () => {
        expect(apiBaseUrl('https://app.messora.tech')).toBe(
            'https://app.messora.tech/api/v1',
        );
    });
});

describe('token storage', () => {
    it('keys are valid SecureStore keys, one per host', () => {
        expect(sessionKey('localhost:8080')).toBe(
            'messora.session.localhost_8080',
        );
        expect(sessionKey('Acme.messora.tech')).toMatch(/^[A-Za-z0-9._-]+$/);
    });

    it('round-trips a session in the keychain', async () => {
        await writeSession('acme.messora.tech', { accessToken: 'tok' });
        expect(SecureStore.setItemAsync).toHaveBeenCalled();
        expect(await readSession('acme.messora.tech')).toEqual({
            accessToken: 'tok',
        });
        await clearSession('acme.messora.tech');
        expect(await readSession('acme.messora.tech')).toBeNull();
    });
});

function fakeFetch(status: number, body: unknown) {
    return jest.fn(async (input: Request) => {
        void input;
        return new Response(JSON.stringify(body), {
            status,
            headers: { 'Content-Type': 'application/json' },
        });
    }) as unknown as jest.Mock & typeof fetch;
}

describe('api client', () => {
    it('calls the workspace host with its bearer token', async () => {
        await writeSession('acme.messora.tech', { accessToken: 'secret' });
        const fetch = fakeFetch(200, { status: 'operational' });
        const client = createApiClient({
            origin: 'https://acme.messora.tech',
            host: 'acme.messora.tech',
            locale: 'tr-TR',
            fetch,
        });
        await client.GET('/status');
        const req = fetch.mock.calls[0]![0] as Request;
        expect(req.url).toBe('https://acme.messora.tech/api/v1/status');
        expect(req.headers.get('Authorization')).toBe('Bearer secret');
        expect(req.headers.get('Accept-Language')).toBe('tr-TR');
        await clearSession('acme.messora.tech');
    });

    it('turns the error envelope into ApiError', async () => {
        const fetch = fakeFetch(401, {
            error: { code: 'unauthenticated', message: 'Sign in' },
            meta: { request_id: 'r1' },
        });
        const client = createApiClient({
            origin: 'https://a.b.c',
            host: 'a.b.c',
            fetch,
        });
        await expect(unwrap(client.GET('/appearance'))).rejects.toMatchObject({
            status: 401,
            code: 'unauthenticated',
            requestId: 'r1',
        });
        await expect(unwrap(client.GET('/appearance'))).rejects.toBeInstanceOf(
            ApiError,
        );
    });

    it('verifies a host through the public status endpoint', async () => {
        const ok = await verifyWorkspaceHost('app.messora.tech', {
            fetch: fakeFetch(200, {
                status: 'operational',
                updated_at: '2026-11-29T00:00:00Z',
                components: [],
                incidents: [],
                maintenances: [],
            }),
        });
        expect(ok).toEqual({
            ok: true,
            host: {
                host: 'app.messora.tech',
                origin: 'https://app.messora.tech',
            },
        });
        expect(
            await verifyWorkspaceHost('app.messora.tech', {
                fetch: fakeFetch(404, {}),
            }),
        ).toEqual({ ok: false, reason: 'unreachable' });
        expect(await verifyWorkspaceHost('not a host')).toEqual({
            ok: false,
            reason: 'invalid',
        });
    });
});
