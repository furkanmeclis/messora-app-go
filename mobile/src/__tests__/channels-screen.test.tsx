import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import { ChannelsScreen } from '@/features/channels/channels-screen';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui';
import { WorkspaceProvider } from '@/workspace/workspaces';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
    useRouter: () => ({
        push: mockPush,
        navigate: mockPush,
        back: jest.fn(),
        replace: jest.fn(),
        canGoBack: () => true,
    }),
}));

let mockWidth = 390;
jest.mock('@/design/layout', () => {
    const actual = jest.requireActual('@/design/layout');
    return {
        ...actual,
        useLayout: () => actual.layoutFor(mockWidth, 844),
    };
});

const WS = 'app.messora.tech~t1';

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

function mockApi() {
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        const meta = { request_id: 'r' };
        switch (url.pathname) {
            case '/api/v1/me':
                return json({
                    data: { permissions: ['channels.read'], user: {} },
                    meta,
                });
            case '/api/v1/channels/accounts':
                return json({
                    data: [
                        {
                            id: 'a1',
                            name: 'Acme WABA',
                            waba_id: '123',
                            connection_method: 'tech_provider',
                            status: 'error',
                            last_error: 'Token revoked',
                            app_secret_configured: true,
                            created_at: '2026-01-01T00:00:00Z',
                            last_synced_at: null,
                            token: {
                                type: 'SYSTEM_USER',
                                expires_at: null,
                                data_access_expires_at: null,
                                scopes: [],
                                checked_at: null,
                                warning: null,
                            },
                        },
                    ],
                    meta,
                });
            case '/api/v1/channels/phone-numbers':
                return json({
                    data: [
                        {
                            id: 'n1',
                            account_id: 'a1',
                            account_name: 'Acme WABA',
                            phone_number_id: '1065',
                            display_phone_number: '+90 212 555 01 23',
                            verified_name: 'Acme',
                            quality_rating: 'YELLOW',
                            messaging_limit: 'TIER_10K',
                            is_default: true,
                            throughput_mps: 80,
                        },
                    ],
                    meta,
                });
            default:
                return json({ data: [], meta });
        }
    });
}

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
                frame: { x: 0, y: 0, width: 0, height: 0 },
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
                                    host: 'app.messora.tech',
                                    origin: 'https://app.messora.tech',
                                    name: 'Acme',
                                    tenantId: 't1',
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

beforeEach(async () => {
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mockApi();
});
afterEach(() => jest.restoreAllMocks());

test('shows numbers under their account, read-only', async () => {
    await render(wrap(<ChannelsScreen />));
    expect(await screen.findByText('+90 212 555 01 23')).toBeTruthy();
    expect(screen.getByText('Acme WABA')).toBeTruthy();
    expect(screen.getByText('Error')).toBeTruthy();
    expect(screen.getByText('Token revoked')).toBeTruthy();
    expect(screen.getByText('Medium')).toBeTruthy();
    expect(screen.getByText('10K customers / 24 h')).toBeTruthy();
    expect(screen.getByText('80 msg/s')).toBeTruthy();
    expect(screen.getByLabelText('Default')).toBeTruthy();
    // Nothing to connect or disconnect in the app.
    expect(screen.queryByRole('button', { name: /connect/i })).toBeNull();
});
