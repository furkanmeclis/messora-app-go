import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Alert, Share } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import { AiAppsScreen } from '@/features/ai-apps/ai-apps-screen';
import { BRANDS } from '@/features/ai-apps/brands';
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

const mockCopy = jest.fn();
jest.mock('expo-clipboard', () => ({
    setStringAsync: async (s: string) => mockCopy(s),
}));

const WS = 'app.messora.tech~t1';

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

const ENDPOINT = 'https://acme.messora.tech/mcp';

const connection = (over: object = {}) => ({
    id: 'c1',
    client: {
        client_id: 'x',
        name: 'claude-ai',
        brand: 'claude',
        verified: true,
        claims: null,
        client_uri: null,
        redirect_host: 'claude.ai',
    },
    user: { id: 'u1', name: 'Ayşe', email: 'ayse@acme.com' },
    scopes: ['contacts', 'inbox'],
    created_at: '2026-11-01T10:00:00Z',
    last_used_at: null,
    tool_calls: 12,
    revoked_at: null,
    revoked_by: null,
    mine: true,
    ...over,
});

let inPlan = true;
let permissions: string[] = [];
let connections: object[] = [];
let calls: { method: string; path: string; scope: string | null }[] = [];

function mockApi() {
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        const path = url.pathname.replace('/api/v1', '');
        calls.push({
            method: req.method,
            path,
            scope: url.searchParams.get('scope'),
        });
        const meta = { request_id: 'r' };
        if (req.method === 'DELETE') {
            connections = [];
            return new Response(null, { status: 204 });
        }
        if (path === '/me')
            return json({ data: { permissions, user: {} }, meta });
        if (path === '/mcp/info')
            return json({
                data: {
                    endpoint: ENDPOINT,
                    in_plan: inPlan,
                    tools: 20,
                    categories: [
                        {
                            key: 'contacts',
                            in_plan: true,
                            tools: 12,
                            read_only: false,
                        },
                        {
                            key: 'campaigns',
                            in_plan: false,
                            tools: 0,
                            read_only: false,
                        },
                        {
                            key: 'library',
                            in_plan: true,
                            tools: 2,
                            read_only: true,
                        },
                    ],
                },
                meta,
            });
        return json({ data: connections, meta });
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
    inPlan = true;
    permissions = [];
    connections = [connection()];
    calls = [];
    mockCopy.mockClear();
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mockApi();
});
afterEach(() => jest.restoreAllMocks());

/** In tests a native sheet's host takes no touches: call the handler. */
const tapInSheet = (id: string) =>
    act(async () =>
        screen.getByTestId(id).props.onClick?.({ nativeEvent: {} }),
    );

test('connects an app step by step: copy or send the address', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({
        action: 'sharedAction',
        activityType: undefined,
    });
    await render(wrap(<AiAppsScreen />));
    await fireEvent.press(await screen.findByTestId('ai-apps-setup-chatgpt'));
    expect(await screen.findByTestId('ai-apps-address')).toHaveTextContent(
        ENDPOINT,
    );
    expect(screen.getByText('Add it in ChatGPT')).toBeTruthy();
    expect(screen.getByText(/Apps & Connectors/)).toBeTruthy();
    expect(screen.getByText('Allow it in Messora')).toBeTruthy();
    await tapInSheet('ai-apps-copy');
    expect(mockCopy).toHaveBeenCalledWith(ENDPOINT);
    expect(screen.getByText('Copied')).toBeTruthy();
    await tapInSheet('ai-apps-share');
    expect(share).toHaveBeenCalledWith({ message: ENDPOINT });
});

test('Claude Code gets its command instead of the address', async () => {
    await render(wrap(<AiAppsScreen />));
    await fireEvent.press(
        await screen.findByTestId('ai-apps-setup-claudeCode'),
    );
    expect(await screen.findByTestId('ai-apps-address')).toHaveTextContent(
        `claude mcp add --transport http messora ${ENDPOINT}`,
    );
});

test('what apps may do follows the plan and the role', async () => {
    await render(wrap(<AiAppsScreen />));
    expect(await screen.findByTestId('ai-pack-campaigns')).toHaveTextContent(
        /Not in your plan/,
    );
    expect(screen.getByTestId('ai-pack-library')).toHaveTextContent(
        /Read only/,
    );
    // Only those who manage API keys see everyone's apps.
    expect(screen.queryByTestId('ai-apps-scope')).toBeNull();
});

test('a connected app shows its access and is disconnected', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_t, _b, buttons) =>
        buttons?.find((b) => b.style === 'destructive')?.onPress?.(),
    );
    await render(wrap(<AiAppsScreen />));
    await fireEvent.press(await screen.findByTestId('ai-app-c1'));
    expect(await screen.findByTestId('ai-apps-connection')).toBeTruthy();
    expect(screen.getByText('It may use')).toBeTruthy();
    await tapInSheet('ai-apps-disconnect');
    await waitFor(() =>
        expect(calls).toContainEqual({
            method: 'DELETE',
            path: '/mcp/connections/c1',
            scope: null,
        }),
    );
    expect(await screen.findByTestId('ai-apps-none')).toBeTruthy();
});

test('without the plan feature: locked, unless something is connected', async () => {
    inPlan = false;
    const view = await render(wrap(<AiAppsScreen />));
    expect(await screen.findByTestId('ai-apps-locked')).toBeTruthy();
    expect(screen.getByTestId('ai-app-c1')).toBeTruthy();
    expect(screen.queryByTestId('ai-apps-setup-claude')).toBeNull();
    await view.unmount();
    connections = [];
    await render(wrap(<AiAppsScreen />));
    expect(await screen.findByTestId('locked-mcp_server')).toBeTruthy();
});

test('every recognised app has a mark', () => {
    for (const b of Object.values(BRANDS)) expect(b.mark).toMatch(/^[mM]/);
});
