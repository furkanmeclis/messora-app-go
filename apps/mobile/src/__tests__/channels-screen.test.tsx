import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import {
    ChannelsScreen,
    MetaNotice,
} from '@/features/channels/channels-screen';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui/kit';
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
    // The native header: render its buttons inline.
    Stack: {
        Screen: ({
            options,
        }: {
            options?: { headerRight?: () => ReactNode };
        }) => options?.headerRight?.() ?? null,
    },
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

// What the server says about the number's messaging limit.
let limits: Record<string, unknown>;

function mockApi(account: object = {}) {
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
                            ...account,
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
                            ...limits,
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

function wrap(children: ReactNode, locale: 'en' | 'tr' = 'en') {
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
            <PreferencesProvider initial={{ ...defaultPreferences, locale }}>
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
    limits = { messaging_limit: 'TIER_10K' };
    mockApi();
});
afterEach(() => jest.restoreAllMocks());

test('shows numbers under their account, read-only', async () => {
    await render(wrap(<ChannelsScreen />));
    expect(await screen.findByText('+90 212 555 01 23')).toBeTruthy();
    expect(screen.getByText('Acme WABA')).toBeTruthy();
    expect(screen.getByText('Error')).toBeTruthy();
    expect(screen.getByLabelText('Quality: Medium')).toBeTruthy();
    expect(
        screen.getByLabelText('Messaging limit: 10K customers / 24 h'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Throughput: 80 msg/s')).toBeTruthy();
    expect(screen.getByLabelText('Default')).toBeTruthy();
    // Nothing to connect or disconnect in the app.
    expect(screen.queryByRole('button', { name: /connect/i })).toBeNull();
});

test('a limit Meta has not reported says what applies until then', async () => {
    limits = {
        messaging_limit: '',
        campaign_limit: { tier: '', limit: 250, assumed: true },
    };
    await render(wrap(<ChannelsScreen />));
    expect(
        await screen.findByLabelText('Messaging limit: Unknown'),
    ).toBeTruthy();
    expect(screen.getByText(/at most 250 people a day/)).toBeTruthy();
});

test('a number shows the limit another number of its account knows', async () => {
    limits = {
        messaging_limit: '',
        campaign_limit: { tier: 'TIER_2K', limit: 2000, assumed: false },
    };
    await render(wrap(<ChannelsScreen />));
    expect(
        await screen.findByLabelText('Messaging limit: 2K customers / 24 h'),
    ).toBeTruthy();
    expect(screen.queryByText(/people a day/)).toBeNull();
});

test('a disconnected account says to reconnect it in the web panel', async () => {
    mockApi({
        status: 'disconnected',
        disconnect_reason: 'partner_removed',
        last_error: null,
    });
    await render(wrap(<ChannelsScreen />));
    expect(
        await screen.findByText(/open Messora’s web panel on a computer/),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: /connect/i })).toBeNull();
});

test('Meta’s problems are explained in the user’s language', async () => {
    const view = await render(
        wrap(
            <>
                <MetaNotice
                    testID="known"
                    raw="This token expires on 2027-01-27. A System User token (Business Settings → System users → Generate token) never expires; replace it before then."
                />
                <MetaNotice
                    testID="unknown"
                    raw="(#987654) Something new happened"
                />
            </>,
            'tr',
        ),
    );
    const said = (id: string) =>
        screen.getByTestId(id).props.accessibilityLabel as string;
    expect(said('known')).toMatch(/27/);
    expect(said('known')).not.toMatch(/token expires/);
    // An unknown one says so and keeps Meta's code.
    expect(said('unknown')).toMatch(/987654/);
    await view.unmount();
});

test('the header refreshes both lists', async () => {
    await render(wrap(<ChannelsScreen />));
    expect(await screen.findByText('Acme WABA')).toBeTruthy();
    const before = (globalThis.fetch as jest.Mock).mock.calls.length;
    await fireEvent.press(screen.getByTestId('channels-refresh'));
    expect((globalThis.fetch as jest.Mock).mock.calls.length).toBe(before + 2);
});
