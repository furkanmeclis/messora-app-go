import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { readSession, writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import { DeleteAccountScreen } from '@/features/settings/delete-account';
import {
    choicesReady,
    deletedWorkspaces,
    recentlyCancelled,
    requestChoices,
    type WorkspaceOption,
} from '@/features/settings/delete-account-logic';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui/kit';
import { WorkspaceProvider } from '@/workspace/workspaces';

jest.mock('expo-router', () => ({
    useRouter: () => ({
        push: jest.fn(),
        back: jest.fn(),
        replace: jest.fn(),
        canGoBack: () => true,
    }),
    Stack: { Screen: () => null },
}));

const team: WorkspaceOption = {
    tenant: { id: 't1', name: 'Acme', slug: 'acme' },
    role: 'owner',
    sole_owner: true,
    actions: ['transfer', 'delete'],
    candidates: [{ id: 'u2', name: 'Ada', email: 'ada@acme.com' }],
};
const shared: WorkspaceOption = {
    tenant: { id: 't2', name: 'Shared', slug: 'shared' },
    role: 'agent',
    sole_owner: false,
    actions: ['leave'],
    candidates: [],
};

describe('delete-account rules', () => {
    it('needs a candidate for a transfer and sends sole-owner decisions only', () => {
        const opts = [team, shared];
        expect(choicesReady(opts, {})).toBe(false);
        const c = { t1: { action: 'transfer' as const, newOwnerId: 'u2' } };
        expect(choicesReady(opts, c)).toBe(true);
        expect(requestChoices(opts, c)).toEqual([
            { tenant_id: 't1', action: 'transfer', new_owner_id: 'u2' },
        ]);
        const d = { t1: { action: 'delete' as const, newOwnerId: '' } };
        expect(requestChoices(opts, d)).toEqual([
            { tenant_id: 't1', action: 'delete' },
        ]);
        expect(deletedWorkspaces(opts, d)).toEqual(['Acme']);
    });

    it('shows a deletion cancelled by signing in for a week', () => {
        const now = new Date('2026-12-08T00:00:00Z');
        const d = {
            id: 'x',
            status: 'cancelled' as const,
            client: 'mobile' as const,
            requested_at: '',
            scheduled_for: '',
            cancelled_by: 'signed_in' as const,
            cancelled_at: '2026-12-06T00:00:00Z',
            workspaces: [],
        };
        expect(recentlyCancelled(d, now)).toBe(true);
        expect(
            recentlyCancelled(
                { ...d, cancelled_at: '2026-11-01T00:00:00Z' },
                now,
            ),
        ).toBe(false);
        expect(recentlyCancelled({ ...d, cancelled_by: 'admin' }, now)).toBe(
            false,
        );
    });
});

const WS = 'acme.messora.tech~t1';
let posts: unknown[] = [];

function wrap(children: ReactNode) {
    const client = new QueryClient({
        defaultOptions: {
            queries: { retry: false, gcTime: Infinity },
            mutations: { gcTime: Infinity },
        },
    });
    return (
        <SafeAreaProvider
            initialMetrics={{
                frame: { x: 0, y: 0, width: 390, height: 844 },
                insets: { top: 0, left: 0, right: 0, bottom: 0 },
            }}
        >
            <PreferencesProvider
                initial={{ ...defaultPreferences, locale: 'en' }}
            >
                <QueryClientProvider client={client}>
                    <WorkspaceProvider
                        initial={{
                            workspaces: [
                                {
                                    id: WS,
                                    host: 'acme.messora.tech',
                                    origin: 'https://acme.messora.tech',
                                    name: 'Acme',
                                    tenantId: 't1',
                                    user: {
                                        id: 'u1',
                                        name: 'Ayşe Yılmaz',
                                        email: 'ayse@acme.com',
                                    },
                                    signedIn: true,
                                    addedAt: '2026-11-29T00:00:00Z',
                                },
                            ],
                            activeId: WS,
                        }}
                    >
                        <ThemeProvider>
                            <I18nProvider>
                                <ToastProvider>{children}</ToastProvider>
                            </I18nProvider>
                        </ThemeProvider>
                    </WorkspaceProvider>
                </QueryClientProvider>
            </PreferencesProvider>
        </SafeAreaProvider>
    );
}

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

beforeEach(async () => {
    await writeSession(WS, {
        origin: 'https://acme.messora.tech',
        accessToken: 'msa_test',
    });
    posts = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        const meta = { request_id: 'r' };
        if (url.pathname === '/api/v1/me/account-deletion') {
            if (req.method === 'POST') {
                const body = JSON.parse(await req.text());
                posts.push(body);
                if (body.password !== 'right-password')
                    return json(
                        {
                            error: {
                                code: 'INVALID_CREDENTIALS',
                                message: 'wrong',
                            },
                        },
                        401,
                    );
                return json(
                    {
                        data: {
                            id: 'd1',
                            status: 'scheduled',
                            client: 'mobile',
                            requested_at: '2026-12-08T00:00:00Z',
                            scheduled_for: '2027-01-07T00:00:00Z',
                            workspaces: [],
                        },
                        meta,
                    },
                    202,
                );
            }
            return json({
                data: {
                    grace_days: 30,
                    backup_retention_days: 30,
                    requires_code: false,
                    allowed: true,
                    workspaces: [team],
                    deletion: null,
                },
                meta,
            });
        }
        return new Response(null, { status: 204 });
    });
});
afterEach(() => jest.restoreAllMocks());

test('the account is deleted after the decision, the password, the confirmation and the alert', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
        buttons?.find((b) => b.style === 'destructive')?.onPress?.();
    });
    await render(wrap(<DeleteAccountScreen />));
    const submit = await screen.findByTestId('delete-account-submit');
    // Nothing filled in: the row does nothing.
    await fireEvent(submit, 'buttonPress');
    expect(posts).toEqual([]);

    await fireEvent(
        screen.getByTestId('delete-account-acme-delete'),
        'buttonPress',
    );
    await fireEvent(
        screen.getByTestId('delete-account-password'),
        'textChange',
        {
            nativeEvent: { value: 'wrong-password' },
        },
    );
    await fireEvent(
        screen.getByTestId('delete-account-confirm'),
        'valueChange',
        true,
    );
    await fireEvent(screen.getByTestId('delete-account-submit'), 'buttonPress');
    expect(await screen.findByTestId('delete-account-error')).toBeTruthy();

    await fireEvent(
        screen.getByTestId('delete-account-password'),
        'textChange',
        {
            nativeEvent: { value: 'right-password' },
        },
    );
    await fireEvent(screen.getByTestId('delete-account-submit'), 'buttonPress');
    await waitFor(() => expect(posts).toHaveLength(2));
    expect(posts[1]).toEqual({
        password: 'right-password',
        confirm: true,
        workspaces: [{ tenant_id: 't1', action: 'delete' }],
    });
    // Every session ended on the server: this device signs out too.
    await waitFor(async () => expect(await readSession(WS)).toBeNull());
});
