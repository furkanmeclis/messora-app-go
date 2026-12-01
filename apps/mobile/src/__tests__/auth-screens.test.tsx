import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import SignIn from '@/app/sign-in';
import AddWorkspace from '@/app/workspace/add';
import { ThemeProvider } from '@/design/theme';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui/kit';
import { WorkspaceProvider } from '@/workspace/workspaces';

const mockPush = jest.fn();
const mockBack = jest.fn();
let mockParams: { origin?: string } = { origin: 'https://acme.messora.tech' };
jest.mock('expo-router', () => ({
    useRouter: () => ({
        push: mockPush,
        back: mockBack,
        replace: jest.fn(),
        dismiss: jest.fn(),
        dismissAll: jest.fn(),
        canGoBack: () => true,
    }),
    useLocalSearchParams: () => mockParams,
    Redirect: () => null,
    // The native header's options: render its buttons inline.
    Stack: {
        Screen: ({
            options,
        }: {
            options?: {
                headerLeft?: () => ReactNode;
                headerRight?: () => ReactNode;
            };
        }) => {
            const { View } = jest.requireActual('react-native');
            return (
                <View>
                    {options?.headerLeft?.()}
                    {options?.headerRight?.()}
                </View>
            );
        },
    },
}));
jest.mock('expo-web-browser', () => ({
    maybeCompleteAuthSession: jest.fn(),
    openBrowserAsync: jest.fn(),
}));
jest.mock('expo-auth-session/providers/google', () => ({
    useIdTokenAuthRequest: () => [null, null, jest.fn()],
}));

type Call = { method: string; path: string; body?: unknown };
let calls: Call[] = [];

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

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
                        initial={{ workspaces: [], activeId: null }}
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

beforeEach(() => {
    mockPush.mockClear();
    mockBack.mockClear();
    mockParams = { origin: 'https://acme.messora.tech' };
    calls = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const path = new URL(req.url).pathname.replace('/api/v1', '');
        const text = req.method === 'GET' ? '' : await req.text();
        calls.push({
            method: req.method,
            path,
            body: text ? JSON.parse(text) : undefined,
        });
        if (path === '/mobile/auth/capabilities')
            return json({
                data: {
                    workspace: null,
                    google: { enabled: false },
                    password_reset: true,
                },
                meta: { request_id: 'r' },
            });
        if (path === '/mobile/auth/login')
            return json({
                data: { status: 'mfa_required', mfa_token: 'mfa1' },
                meta: { request_id: 'r' },
            });
        return json({ error: { code: 'NOT_FOUND' } }, 404);
    });
});
afterEach(() => jest.restoreAllMocks());

const tap = (id: string) => fireEvent.press(screen.getByTestId(id));
const type = (id: string, value: string) =>
    fireEvent.changeText(screen.getByTestId(id), value);

test('the shared address signs in straight away; own address is a link', async () => {
    mockParams = {};
    await render(wrap(<SignIn />));
    expect(await screen.findByTestId('sign-in-email')).toBeTruthy();
    expect(screen.queryByTestId('sign-in-host-chip')).toBeNull();
    await tap('sign-in-other');
    expect(mockPush).toHaveBeenCalledWith('/workspace/add');
});

test('adding a workspace checks a typed address inline', async () => {
    await render(wrap(<AddWorkspace />));
    // Continue waits for an address.
    expect(screen.getByTestId('workspace-continue')).toBeDisabled();
    await type('workspace-host', 'not a host');
    await tap('workspace-continue');
    expect(await screen.findByTestId('workspace-host-error')).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('workspace-cancel'));
    expect(mockBack).toHaveBeenCalled();
});

test('signing in with a password moves on to the authenticator code', async () => {
    await render(wrap(<SignIn />));
    expect(await screen.findByTestId('sign-in-forgot')).toBeTruthy();
    expect(screen.getByTestId('sign-in-host-chip')).toBeTruthy();
    await type('sign-in-email', ' ayse@acme.com ');
    await type('sign-in-password', 'secret');
    await tap('sign-in-submit');
    expect(await screen.findByTestId('sign-in-code')).toBeTruthy();
    const login = calls.find((c) => c.path === '/mobile/auth/login');
    expect(login?.body).toMatchObject({
        email: 'ayse@acme.com',
        password: 'secret',
    });
    await tap('sign-in-start-over');
    await waitFor(() =>
        expect(screen.getByTestId('sign-in-email')).toBeTruthy(),
    );
});
