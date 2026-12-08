import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import {
    canAddConnection,
    connectBody,
    connectFields,
    connectionPoll,
    CONNECTION_POLL_FOR_MS,
    CONNECTION_POLL_MS,
    type ConnectionSpec,
} from '@/features/market/api';
import { ExtensionDetailScreen } from '@/features/market/extension-detail';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui/kit';
import { WorkspaceProvider } from '@/workspace/workspaces';

jest.mock('expo-web-browser', () => ({
    openBrowserAsync: jest.fn(() => Promise.resolve({ type: 'dismiss' })),
}));
// The detail screen's previews show template media (native players).
jest.mock('expo-audio', () => ({
    useAudioPlayer: () => ({ play: jest.fn(), pause: jest.fn() }),
    useAudioPlayerStatus: () => ({
        playing: false,
        duration: 3,
        currentTime: 0,
    }),
}));
jest.mock('expo-video', () => ({
    useVideoPlayer: () => ({}),
    VideoView: () => null,
}));

const WS = 'app.messora.tech~t1';

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

const spec: ConnectionSpec = {
    auth: 'oauth2',
    multiple: true,
    manual: true,
    oauth_fields: ['store_url'],
    fields: [
        {
            key: 'store_url',
            type: 'url',
            label: 'Store address',
            placeholder: 'https://shop.example.com',
            optional: false,
        },
        {
            key: 'consumer_key',
            type: 'secret',
            label: 'Consumer key',
            optional: false,
        },
        {
            key: 'consumer_secret',
            type: 'secret',
            label: 'Consumer secret',
            optional: false,
        },
    ],
};

const connection = (id: string, extra = {}) => ({
    id,
    extension: 'woocommerce',
    name: 'Main store',
    external_url: 'https://shop.example.com',
    method: 'api_key',
    status: 'active',
    error_code: '',
    error_message: '',
    created_at: '2026-12-01T00:00:00Z',
    last_ok_at: '2026-12-07T10:00:00Z',
    credentials: [
        { field: 'consumer_key', hint: 'ab12' },
        { field: 'consumer_secret', hint: '' },
    ],
    webhooks: { processed: 12, failed: 1 },
    ...extra,
});

const detail = {
    key: 'woocommerce',
    name: 'WooCommerce',
    kind: 'integration',
    version: '1.0.0',
    free: true,
    featured: false,
    categories: [],
    summary: '',
    description: '',
    guide: 'Connect your store.',
    icon_svg: '',
    installed: true,
    items: [],
    connection: spec,
    installation: {
        key: 'woocommerce',
        name: 'WooCommerce',
        icon_svg: '',
        installed_at: '2026-12-01T00:00:00Z',
        items: [],
        language: 'en',
        version: '1.0.0',
    },
    privacy: {
        flows: [],
        not_done: [],
        responsibility: 'You',
        role: 'Processor',
        stored: [],
        subprocessor: false,
        text_hash: 'h',
        version: 1,
    },
};

let calls: { method: string; path: string; body: string }[] = [];
let created: ReturnType<typeof connection>[] = [];

function mockApi() {
    calls = [];
    created = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        const body = req.method === 'GET' ? '' : await req.clone().text();
        calls.push({ method: req.method, path: url.pathname, body });
        const meta = { request_id: 'r' };
        const base = '/api/v1/extensions/woocommerce';
        switch (`${req.method} ${url.pathname}`) {
            case `GET ${base}`:
                return json({ data: detail, meta });
            case `GET ${base}/connections`:
                return json({
                    data: [
                        ...created,
                        connection('c1'),
                        connection('c2', {
                            name: 'Outlet',
                            status: 'failing',
                            error_code: 'auth',
                            error_message: '401 Unauthorized',
                        }),
                    ],
                    meta,
                });
            case `POST ${base}/connections`: {
                const b = JSON.parse(body);
                const c = connection(`c${3 + created.length}`, {
                    name: 'New',
                    method: b.method,
                    status: b.method === 'oauth2' ? 'pending' : 'connecting',
                    authorize_url:
                        b.method === 'oauth2'
                            ? 'https://shop.example.com/wc-auth/v1/authorize?x=1'
                            : undefined,
                });
                created.unshift(c);
                return json({ data: c, meta }, 201);
            }
            case `DELETE ${base}/connections/c1`:
                return json({
                    data: connection('c1', { status: 'removing' }),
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

/** The sheet's header button (a native button): call its handler. */
const tapInSheet = async (testID: string) => {
    const el = screen.getByTestId(testID);
    await act(async () => el.props.onClick({ nativeEvent: {} }));
};

beforeEach(async () => {
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mockApi();
});
afterEach(() => jest.restoreAllMocks());

test('form fields, request body, polling and the add rule', () => {
    expect(connectFields(spec, 'oauth2').map((f) => f.key)).toEqual([
        'store_url',
    ]);
    expect(connectFields(spec, 'api_key')).toHaveLength(3);
    expect(
        connectBody(
            spec,
            'oauth2',
            { store_url: ' https://a.test ', consumer_key: 'k' },
            '  ',
        ),
    ).toEqual({ method: 'oauth2', fields: { store_url: 'https://a.test' } });
    expect(
        connectBody(spec, 'api_key', { consumer_key: 'k' }, ' Shop '),
    ).toEqual({
        method: 'api_key',
        fields: { consumer_key: 'k' },
        name: 'Shop',
    });
    const now = 1_000_000;
    expect(connectionPoll([{ status: 'pending' }], now, now)).toBe(
        CONNECTION_POLL_MS,
    );
    expect(
        connectionPoll(
            [{ status: 'connecting' }],
            now - CONNECTION_POLL_FOR_MS,
            now,
        ),
    ).toBe(false);
    expect(connectionPoll([{ status: 'active' }], now, now)).toBe(false);
    expect(connectionPoll(undefined, now, now)).toBe(false);
    expect(canAddConnection({ multiple: false }, [])).toBe(true);
    expect(
        canAddConnection({ multiple: false }, [{ status: 'removing' }]),
    ).toBe(true);
    expect(canAddConnection({ multiple: false }, [{ status: 'active' }])).toBe(
        false,
    );
    expect(canAddConnection({ multiple: true }, [{ status: 'active' }])).toBe(
        true,
    );
});

test('lists connections with status, problem, health and key hints', async () => {
    await render(wrap(<ExtensionDetailScreen extensionKey="woocommerce" />));
    expect(await screen.findByTestId('connection-c1')).toBeTruthy();
    expect(screen.getByText('Main store')).toBeTruthy();
    expect(screen.getByText('Outlet')).toBeTruthy();
    expect(screen.getByText('Connected')).toBeTruthy();
    expect(screen.getByText('Problem')).toBeTruthy();
    expect(
        screen.getByText('The keys were refused. (401 Unauthorized)'),
    ).toBeTruthy();
    expect(screen.getAllByText('12 processed, 1 failed')).toHaveLength(2);
    expect(screen.getAllByText('Consumer key')).toHaveLength(2);
    expect(screen.getAllByText('…ab12')).toHaveLength(2);
    // An empty hint is not shown.
    expect(screen.queryByText('Consumer secret')).toBeNull();
    expect(screen.getByTestId('connection-add')).toBeTruthy();
});

test('connects with approval in the browser, or with keys entered by hand', async () => {
    await render(wrap(<ExtensionDetailScreen extensionKey="woocommerce" />));
    await fireEvent(await screen.findByTestId('connection-add'), 'buttonPress');
    // oauth2 asks only for the address.
    expect(
        await screen.findByTestId('connection-field-store_url'),
    ).toBeTruthy();
    expect(screen.queryByTestId('connection-field-consumer_key')).toBeNull();
    await fireEvent.changeText(
        screen.getByTestId('connection-field-store_url'),
        'https://shop.example.com',
    );
    await tapInSheet('connection-submit');
    await waitFor(() =>
        expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(
            'https://shop.example.com/wc-auth/v1/authorize?x=1',
        ),
    );
    const post = calls.find((c) => c.method === 'POST')!;
    expect(JSON.parse(post.body)).toEqual({
        method: 'oauth2',
        fields: { store_url: 'https://shop.example.com' },
    });
    expect(await screen.findByText('Waiting for approval')).toBeTruthy();

    // The keys instead: every field, the secrets hidden.
    await fireEvent(screen.getByTestId('connection-add'), 'buttonPress');
    await screen.findByTestId('connection-method-toggle');
    await tapInSheet('connection-method-toggle');
    const key = await screen.findByTestId('connection-field-consumer_key');
    expect(key.props.secureTextEntry).toBe(true);
    await fireEvent.changeText(
        screen.getByTestId('connection-field-store_url'),
        'https://shop.example.com',
    );
    await fireEvent.changeText(key, 'ck_1');
    await fireEvent.changeText(
        screen.getByTestId('connection-field-consumer_secret'),
        'cs_1',
    );
    await tapInSheet('connection-submit');
    await waitFor(() =>
        expect(calls.filter((c) => c.method === 'POST')).toHaveLength(2),
    );
    expect(
        JSON.parse(calls.filter((c) => c.method === 'POST')[1]!.body),
    ).toEqual({
        method: 'api_key',
        fields: {
            store_url: 'https://shop.example.com',
            consumer_key: 'ck_1',
            consumer_secret: 'cs_1',
        },
    });
});

test('a connection is removed after confirming', async () => {
    const alert = jest
        .spyOn(Alert, 'alert')
        .mockImplementation((_t, _b, buttons) =>
            buttons?.find((b) => b.style === 'destructive')?.onPress?.(),
        );
    await render(wrap(<ExtensionDetailScreen extensionKey="woocommerce" />));
    await screen.findByTestId('connection-c1');
    await fireEvent(
        screen.getAllByTestId('connection-remove')[0]!,
        'buttonPress',
    );
    expect(alert).toHaveBeenCalledWith(
        'Remove Main store?',
        expect.any(String),
        expect.any(Array),
    );
    await waitFor(() =>
        expect(screen.queryByTestId('connection-c1')).toBeNull(),
    );
    expect(
        calls.some(
            (c) =>
                c.method === 'DELETE' &&
                c.path === '/api/v1/extensions/woocommerce/connections/c1',
        ),
    ).toBe(true);
});
