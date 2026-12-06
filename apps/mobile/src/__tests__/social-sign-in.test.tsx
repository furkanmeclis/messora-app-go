import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react-native';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { Schemas } from '@/api/client';
import SignIn from '@/app/sign-in';
import {
    googleIdToken,
    iosRedirectUri,
    offersApple,
    offersGoogle,
} from '@/auth/google';
import { config } from '@/config';
import { ThemeProvider } from '@/design/theme';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui/kit';
import { WorkspaceProvider } from '@/workspace/workspaces';

type Capabilities = Schemas['MobileAuthCapabilities'];

const mockNativeGoogle = jest.fn();
jest.mock('expo', () => ({
    ...jest.requireActual('expo'),
    requireOptionalNativeModule: (name: string) =>
        name === 'MessoraGoogleSignIn'
            ? { signIn: (...a: unknown[]) => mockNativeGoogle(...a) }
            : jest.requireActual('expo').requireOptionalNativeModule(name),
}));

const mockApple = jest.fn();
jest.mock('expo-apple-authentication', () => {
    const { Pressable } = jest.requireActual('react-native');
    return {
        signInAsync: (...a: unknown[]) => mockApple(...a),
        AppleAuthenticationButton: Pressable,
        AppleAuthenticationButtonType: { CONTINUE: 1 },
        AppleAuthenticationButtonStyle: { WHITE: 0, BLACK: 2 },
        AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
    };
});

const mockPrompt = jest.fn();
const mockRequest = jest.fn();
const mockExchange = jest.fn();
jest.mock('expo-auth-session', () => ({
    AuthRequest: class {
        codeVerifier = 'verifier';
        constructor(c: unknown) {
            mockRequest(c);
        }
        promptAsync = mockPrompt;
    },
    exchangeCodeAsync: (...a: unknown[]) => mockExchange(...a),
}));

jest.mock('expo-router', () => ({
    useRouter: () => ({
        push: jest.fn(),
        replace: jest.fn(),
        dismissAll: jest.fn(),
    }),
    useLocalSearchParams: () => ({}),
}));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

const IOS_ID = '1234-abc.apps.googleusercontent.com';
const google = { enabled: true, web_client_id: 'web.apps', ios: true };
const caps = (c: Partial<Capabilities>): Capabilities => ({
    workspace: null,
    password_reset: true,
    passkeys: false,
    google: { enabled: false, web_client_id: null },
    ...c,
});
const canceled = () =>
    Object.assign(new Error('canceled'), { code: 'ERR_REQUEST_CANCELED' });

let served: Capabilities;
let calls: { path: string; body?: unknown }[];
let loginAnswer: () => Response;

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });
const data = (d: unknown) => json({ data: d, meta: { request_id: 'r' } });

beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    jest.replaceProperty(config, 'google', { iosClientId: IOS_ID });
    for (const m of [
        mockNativeGoogle,
        mockApple,
        mockPrompt,
        mockRequest,
        mockExchange,
    ])
        m.mockReset();
    served = caps({});
    calls = [];
    loginAnswer = () => data({ status: 'mfa_required', mfa_token: 'm1' });
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const path = new URL(req.url).pathname.replace('/api/v1', '');
        const text = req.method === 'GET' ? '' : await req.text();
        calls.push({ path, body: text ? JSON.parse(text) : undefined });
        if (path === '/mobile/auth/capabilities') return data(served);
        if (path.endsWith('/nonce'))
            return data({
                nonce: 'server-nonce',
                expires_at: '2030-01-01T00:00:00Z',
            });
        return loginAnswer();
    });
});
afterEach(() => jest.restoreAllMocks());

async function openSignIn() {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    await render(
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
                                <ToastProvider>
                                    <SignIn />
                                </ToastProvider>
                            </I18nProvider>
                        </ThemeProvider>
                    </WorkspaceProvider>
                </QueryClientProvider>
            </PreferencesProvider>
        </SafeAreaProvider>,
    );
    await screen.findByTestId('sign-in-forgot');
}

test('Apple is offered on iOS only, and only by servers that have it', () => {
    expect(offersApple(undefined)).toBe(false);
    expect(offersApple(caps({}))).toBe(false); // an older server
    expect(offersApple(caps({ apple: { enabled: false } }))).toBe(false);
    expect(offersApple(caps({ apple: { enabled: true } }))).toBe(true);
    jest.replaceProperty(Platform, 'OS', 'android');
    expect(offersApple(caps({ apple: { enabled: true } }))).toBe(false);
});

test('Google on iOS needs Apple next to it and a client ID', () => {
    const both = caps({ google, apple: { enabled: true } });
    expect(offersGoogle(both)).toBe(true);
    expect(offersGoogle(caps({ google }))).toBe(false);
    expect(
        offersGoogle(
            caps({
                google: { ...google, ios: false },
                apple: { enabled: true },
            }),
        ),
    ).toBe(false);
    jest.replaceProperty(config, 'google', { iosClientId: undefined });
    expect(offersGoogle(both)).toBe(false);
});

test('Google on Android needs the web client only', () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    jest.replaceProperty(config, 'google', { iosClientId: undefined });
    expect(offersGoogle(caps({ google }))).toBe(true);
    expect(offersGoogle(caps({ google: { ...google, android: false } }))).toBe(
        false,
    );
    expect(
        offersGoogle(caps({ google: { enabled: true, web_client_id: null } })),
    ).toBe(false);
});

test('Google on iOS: reversed client ID, PKCE and the code exchange', async () => {
    expect(iosRedirectUri(IOS_ID)).toBe(
        'com.googleusercontent.apps.1234-abc:/oauthredirect',
    );
    mockPrompt.mockResolvedValue({ type: 'success', params: { code: 'c1' } });
    mockExchange.mockResolvedValue({ idToken: 'idt' });
    expect(await googleIdToken('web.apps', 'n1')).toBe('idt');
    expect(mockRequest).toHaveBeenCalledWith(
        expect.objectContaining({
            clientId: IOS_ID,
            redirectUri: iosRedirectUri(IOS_ID),
            usePKCE: true,
            extraParams: { nonce: 'n1' },
        }),
    );
    expect(mockExchange.mock.calls[0][0]).toMatchObject({
        code: 'c1',
        extraParams: { code_verifier: 'verifier' },
    });
    mockPrompt.mockResolvedValue({ type: 'cancel' });
    expect(await googleIdToken('web.apps', 'n1')).toBeNull();
});

test('Google on Android goes through the Credential Manager', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    mockNativeGoogle.mockResolvedValueOnce('idt');
    expect(await googleIdToken('web.apps', 'n1')).toBe('idt');
    expect(mockNativeGoogle).toHaveBeenCalledWith('web.apps', 'n1');
    mockNativeGoogle.mockRejectedValueOnce(canceled());
    expect(await googleIdToken('web.apps', 'n1')).toBeNull();
    mockNativeGoogle.mockRejectedValueOnce(new Error('no play services'));
    await expect(googleIdToken('web.apps', 'n1')).rejects.toThrow();
});

test('signing in with Apple sends the token with the nonce; MFA follows', async () => {
    served = caps({ google, apple: { enabled: true } });
    mockApple.mockResolvedValue({
        identityToken: 'apple-idt',
        authorizationCode: 'apple-code',
    });
    await openSignIn();
    expect(await screen.findByTestId('sign-in-google')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('sign-in-apple'));
    expect(await screen.findByTestId('sign-in-code')).toBeTruthy();
    expect(mockApple).toHaveBeenCalledWith({
        requestedScopes: [1],
        nonce: 'server-nonce',
    });
    expect(
        calls.find((c) => c.path === '/mobile/auth/apple')?.body,
    ).toMatchObject({
        id_token: 'apple-idt',
        nonce: 'server-nonce',
        authorization_code: 'apple-code',
    });
});

test('closing the sheet says nothing; a hidden address is explained', async () => {
    served = caps({ apple: { enabled: true } });
    loginAnswer = () =>
        json({ error: { code: 'OAUTH_RELAY_NO_ACCOUNT', message: 'x' } }, 403);
    await openSignIn();
    expect(screen.queryByTestId('sign-in-google')).toBeNull();
    mockApple.mockRejectedValueOnce(canceled());
    await fireEvent.press(await screen.findByTestId('sign-in-apple'));
    await waitFor(() => expect(mockApple).toHaveBeenCalledTimes(1));
    expect(calls.some((c) => c.path === '/mobile/auth/apple')).toBe(false);
    mockApple.mockResolvedValueOnce({ identityToken: 'idt' });
    await fireEvent.press(screen.getByTestId('sign-in-apple'));
    expect(
        await screen.findByText(/Apple hides your e-mail address/),
    ).toBeTruthy();
});

test('without the server offering them, neither button is there', async () => {
    await openSignIn();
    expect(screen.queryByTestId('sign-in-apple')).toBeNull();
    expect(screen.queryByTestId('sign-in-google')).toBeNull();
});
