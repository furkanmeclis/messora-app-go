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

import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import {
    ApiKeysScreen,
    DeveloperHub,
    McpScreen,
    WebhookScreen,
} from '@/features/developer/screens';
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
        back: jest.fn(),
        replace: jest.fn(),
        canGoBack: () => true,
    }),
    // The native header's options: render the title and buttons inline.
    Stack: {
        Screen: ({
            options,
        }: {
            options?: { headerRight?: () => ReactNode };
        }) => {
            const { View } = jest.requireActual('react-native');
            return <View>{options?.headerRight?.()}</View>;
        },
    },
}));
// A presented native sheet renders its content in place (its real host
// window takes touches; the test renderer would see `pointerEvents: none`).
jest.mock('@expo/ui', () => {
    const actual = jest.requireActual('@expo/ui');
    const { View } = jest.requireActual('react-native');
    return {
        ...actual,
        BottomSheet: ({
            isPresented,
            children,
            testID,
        }: {
            isPresented: boolean;
            children: ReactNode;
            testID?: string;
        }) => (isPresented ? <View testID={testID}>{children}</View> : null),
    };
});
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));

let mockWidth = 390;
jest.mock('@/design/layout', () => {
    const actual = jest.requireActual('@/design/layout');
    return {
        ...actual,
        useLayout: () => actual.layoutFor(mockWidth, 844),
    };
});

const WS = 'app.messora.tech~t1';
const meta = { request_id: 'r' };

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

type Call = { method: string; path: string; body?: unknown };
let calls: Call[] = [];
let permissions: string[] = [];
let features: string[] = [];
let keys: unknown[] = [];

const key = {
    id: 'k1',
    name: 'CRM integration',
    prefix: 'msk_live_3f9a',
    scopes: ['contacts.read'],
    created_at: '2026-11-02T08:15:00Z',
    created_by: 'Ayşe',
    last_used_at: null,
    expires_at: null,
};

const endpoint = {
    id: 'e1',
    url: 'https://crm.example.com/hooks',
    description: 'CRM sync',
    event_types: ['message.received'],
    active: true,
    secret_last4: '7b9a',
    failure_streak: 0,
    created_at: '2026-11-01T10:00:00Z',
    updated_at: '2026-11-01T10:00:00Z',
};

const delivery = {
    id: 'd1',
    event_id: 'ev1',
    event_type: 'message.received',
    endpoint_id: 'e1',
    status: 'failed',
    attempts: 3,
    created_at: '2026-11-25T08:41:00Z',
    last_status_code: 500,
    last_duration_ms: 84,
    last_response_body: 'boom',
};

function mockApi() {
    calls = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        const path = url.pathname.replace('/api/v1', '');
        const text = req.method === 'GET' ? '' : await req.text();
        calls.push({
            method: req.method,
            path,
            body: text ? JSON.parse(text) : undefined,
        });
        if (path === '/me')
            return json({
                data: {
                    permissions,
                    user: {},
                    tenant: {
                        id: 't1',
                        slug: 'acme',
                        name: 'Acme',
                        api_base_url: 'https://acme.messora.tech/api/v1',
                        plan: { features },
                    },
                },
                meta,
            });
        if (path === '/api-keys' && req.method === 'GET')
            return json({ data: keys, meta });
        if (path === '/api-keys' && req.method === 'POST')
            return json(
                {
                    data: { api_key: key, secret: 'msk_live_SECRET123' },
                    meta,
                },
                201,
            );
        if (path === '/api-keys/k1' && req.method === 'DELETE')
            return new Response(null, { status: 204 });
        if (path === '/webhook-endpoints/e1')
            return json({ data: endpoint, meta });
        if (path === '/webhook-endpoints/e1/deliveries')
            return json({ data: [delivery], meta });
        if (path === '/webhook-deliveries/d1/redeliver')
            return json({ data: { ...delivery, status: 'pending' }, meta });
        if (path === '/mcp/info')
            return json({
                data: {
                    endpoint: 'https://acme.messora.tech/mcp',
                    in_plan: features.includes('mcp_server'),
                    categories: [],
                    tools: 12,
                },
                meta,
            });
        if (path === '/mcp/connections') return json({ data: [], meta });
        return json({ data: [], meta });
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

/** Text drawn by a native (Expo UI) view, which keeps it in a prop. */
const nativeText = (text: string) =>
    screen.container.queryAll((n) => n.props.text === text);
const findNativeText = (text: string) =>
    waitFor(() => {
        const found = nativeText(text);
        expect(found.length).toBeGreaterThan(0);
        return found[0]!;
    });
const tap = (id: string) => fireEvent(screen.getByTestId(id), 'buttonPress');

beforeEach(async () => {
    mockPush.mockClear();
    mockWidth = 390;
    permissions = ['api_keys.manage', 'webhooks.manage', 'contacts.read'];
    features = ['public_api', 'webhooks', 'mcp_server'];
    keys = [key];
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mockApi();
    // Confirmations press their destructive button.
    jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
        buttons?.find((b) => b.style === 'destructive')?.onPress?.();
    });
});
afterEach(() => jest.restoreAllMocks());

test('the hub lists the sections the role allows and opens one', async () => {
    await render(wrap(<DeveloperHub />));
    expect(await screen.findByTestId('developer-apiKeys')).toBeTruthy();
    expect(screen.getByTestId('developer-webhooks')).toBeTruthy();
    expect(screen.getByTestId('developer-mcp')).toBeTruthy();
    await tap('developer-webhooks');
    expect(mockPush).toHaveBeenCalledWith('/developer/webhooks');
});

test('without the permissions only connected apps; locked ones say so', async () => {
    permissions = ['contacts.read'];
    features = [];
    await render(wrap(<DeveloperHub />));
    expect(await screen.findByTestId('developer-mcp')).toBeTruthy();
    expect(screen.queryByTestId('developer-apiKeys')).toBeNull();
    expect(screen.queryByTestId('developer-webhooks')).toBeNull();
    expect(nativeText('Not in your plan').length).toBeGreaterThan(0);
});

test('tablets show the selected section beside the list', async () => {
    mockWidth = 1194;
    await render(wrap(<DeveloperHub />));
    expect(await screen.findByTestId('api-keys')).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
});

test('creating a key shows its secret once', async () => {
    await render(wrap(<ApiKeysScreen />));
    expect(await findNativeText('CRM integration')).toBeTruthy();
    expect(nativeText('https://acme.messora.tech/api/v1')).toHaveLength(1);
    await tap('api-key-create');
    await fireEvent.changeText(screen.getByTestId('api-key-name'), 'Shop');
    await fireEvent.press(screen.getByTestId('api-key-submit'));
    // No scope chosen yet.
    expect(screen.getByTestId('api-key-scopes-error')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('scope-contacts.read'));
    await fireEvent.press(screen.getByTestId('api-key-submit'));
    expect(await screen.findByTestId('secret-sheet')).toBeTruthy();
    expect(screen.getByTestId('secret-value')).toHaveTextContent(
        'msk_live_SECRET123',
    );
    const post = calls.find((c) => c.method === 'POST');
    expect(post?.body).toEqual({ name: 'Shop', scopes: ['contacts.read'] });
    await fireEvent.press(screen.getByTestId('secret-done'));
    await waitFor(() =>
        expect(screen.queryByTestId('secret-sheet')).toBeNull(),
    );
    expect(screen.queryByText('msk_live_SECRET123')).toBeNull();
});

test('revoking a key calls DELETE after the confirmation', async () => {
    await render(wrap(<ApiKeysScreen />));
    await fireEvent(
        await screen.findByTestId('api-key-revoke-k1'),
        'buttonPress',
    );
    await waitFor(() =>
        expect(
            calls.some(
                (c) => c.method === 'DELETE' && c.path === '/api-keys/k1',
            ),
        ).toBe(true),
    );
});

test('without public_api and no keys: the locked state, no create', async () => {
    features = ['webhooks'];
    keys = [];
    await render(wrap(<ApiKeysScreen />));
    expect(await screen.findByTestId('locked-public_api')).toBeTruthy();
    expect(screen.queryByTestId('api-key-create')).toBeNull();
});

test('without public_api existing keys stay revocable', async () => {
    features = [];
    await render(wrap(<ApiKeysScreen />));
    expect(await screen.findByTestId('existing-locked')).toBeTruthy();
    expect(screen.queryByTestId('api-key-create')).toBeNull();
    expect(screen.getByTestId('api-key-revoke-k1')).toBeTruthy();
});

test('an endpoint shows its delivery log and redelivers', async () => {
    await render(wrap(<WebhookScreen id="e1" />));
    expect(await findNativeText('CRM sync')).toBeTruthy();
    await fireEvent(await screen.findByTestId('delivery-d1'), 'buttonPress');
    expect(await screen.findByTestId('delivery-sheet')).toBeTruthy();
    expect(screen.getByText('boom')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('delivery-redeliver'));
    await waitFor(() =>
        expect(
            calls.some((c) => c.path === '/webhook-deliveries/d1/redeliver'),
        ).toBe(true),
    );
});

test('connected apps show the MCP address', async () => {
    await render(wrap(<McpScreen />));
    expect(await findNativeText('https://acme.messora.tech/mcp')).toBeTruthy();
    expect(nativeText('No connected apps yet')).toHaveLength(1);
});
