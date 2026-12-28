import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Passkey } from 'react-native-passkey';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import SignIn from '@/app/sign-in';
import { resendWait } from '@/auth/email-code';
import { PasskeyOffer } from '@/auth/passkey-offer';
import {
    clearPasswordSignIn,
    passwordSignedIn,
} from '@/auth/passkey-offer-state';
import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import { DevicesScreen } from '@/features/settings/devices';
import { SecurityScreen } from '@/features/settings/security';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
    type Preferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui/kit';
import { WorkspaceProvider } from '@/workspace/workspaces';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
    useRouter: () => ({
        push: jest.fn(),
        back: jest.fn(),
        replace: mockReplace,
        dismiss: jest.fn(),
        dismissAll: jest.fn(),
        dismissTo: jest.fn(),
        canGoBack: () => false,
    }),
    useLocalSearchParams: () => ({ origin: 'https://app.messora.tech' }),
    Redirect: () => null,
    Stack: { Screen: () => null },
}));
jest.mock('expo-web-browser', () => ({
    maybeCompleteAuthSession: jest.fn(),
    openBrowserAsync: jest.fn(),
}));

const WS = 'app.messora.tech~t1';
const USER = { id: 'u1', name: 'Nia', email: 'nia@example.com' };
const sheet = Passkey as unknown as Record<
    'isSupported' | 'create' | 'get',
    jest.Mock
>;

type Call = {
    method: string;
    path: string;
    body?: Record<string, unknown>;
    supports: string | null;
};
type Reply = { status?: number; data?: unknown; code?: string };
let calls: Call[] = [];
let replies: Record<string, Reply | ((c: Call) => Reply)> = {};

const inSeconds = (s: number) => new Date(Date.now() + s * 1000).toISOString();
const challenge = (over: Record<string, unknown> = {}) => ({
    token: 'challenge-1',
    sent: true,
    expires_at: inSeconds(600),
    resend_at: inSeconds(-1),
    ...over,
});
const session = {
    access_token: 'msa_new',
    expires_at: inSeconds(3600),
    user: USER,
    workspace: { id: 't1', name: 'Acme', url: 'https://app.messora.tech' },
};
const passkey = {
    id: 'p1',
    name: 'Nia’s phone',
    synced: true,
    created_at: '2026-12-20T00:00:00Z',
    last_used_at: null,
};

beforeEach(async () => {
    calls = [];
    mockReplace.mockClear();
    await AsyncStorage.clear();
    clearPasswordSignIn();
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'msa_test',
    });
    sheet.isSupported.mockReturnValue(true);
    sheet.get.mockReset().mockRejectedValue({ error: 'UserCancelled' });
    sheet.create.mockReset().mockRejectedValue({ error: 'UserCancelled' });
    replies = {
        'GET /mobile/auth/capabilities': {
            data: {
                workspace: null,
                google: { enabled: false },
                password_reset: true,
                passkeys: true,
            },
        },
        'GET /me': {
            data: { user: { ...USER, mfa_enabled: false }, permissions: [] },
        },
        'GET /me/passkeys': { data: [] },
        'GET /me/devices': { data: [] },
        'GET /me/sessions': { data: [] },
        'POST /mobile/auth/passkey/options': {
            data: { ceremony_token: 'cer-1', options: { challenge: 'x' } },
        },
        'POST /me/passkeys/options': {
            data: { ceremony_token: 'cer-2', options: { challenge: 'y' } },
        },
        'POST /me/passkeys': { status: 201, data: passkey },
        'POST /auth/reauth': { status: 204 },
    };
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const path = new URL(req.url).pathname.replace('/api/v1', '');
        const text = req.method === 'GET' ? '' : await req.text();
        const call: Call = {
            method: req.method,
            path,
            body: text ? JSON.parse(text) : undefined,
            supports: req.headers.get('X-App-Supports'),
        };
        calls.push(call);
        const found = replies[`${req.method} ${path}`];
        const r: Reply =
            typeof found === 'function'
                ? found(call)
                : (found ?? { status: 404, code: 'NOT_FOUND' });
        const status = r.status ?? 200;
        if (status === 204) return new Response(null, { status });
        return new Response(
            JSON.stringify(
                r.code
                    ? { error: { code: r.code, message: r.code } }
                    : { data: r.data, meta: { request_id: 'r' } },
            ),
            { status, headers: { 'Content-Type': 'application/json' } },
        );
    });
});
afterEach(() => jest.restoreAllMocks());

function wrap(
    children: ReactNode,
    o: { signedIn?: boolean; preferences?: Partial<Preferences> } = {},
) {
    const client = new QueryClient({
        defaultOptions: {
            queries: { retry: false, gcTime: Infinity },
            mutations: { gcTime: Infinity },
        },
    });
    const workspace = {
        id: WS,
        host: 'app.messora.tech',
        origin: 'https://app.messora.tech',
        name: 'Acme',
        tenantId: 't1',
        user: USER,
        signedIn: true,
        addedAt: '2026-11-29T00:00:00Z',
    };
    return (
        <SafeAreaProvider
            initialMetrics={{
                frame: { x: 0, y: 0, width: 390, height: 844 },
                insets: { top: 0, left: 0, right: 0, bottom: 0 },
            }}
        >
            <PreferencesProvider
                initial={{
                    ...defaultPreferences,
                    locale: 'en',
                    ...o.preferences,
                }}
            >
                <QueryClientProvider client={client}>
                    <WorkspaceProvider
                        initial={
                            o.signedIn
                                ? { workspaces: [workspace], activeId: WS }
                                : { workspaces: [], activeId: null }
                        }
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

const tap = (id: string) => fireEvent.press(screen.getByTestId(id));
const type = (id: string, value: string) =>
    fireEvent.changeText(screen.getByTestId(id), value);
/** A tap inside a native sheet, whose host takes no touches in tests. */
const tapInSheet = (id: string) =>
    act(async () =>
        (
            screen.getByTestId(id).props as { onClick?: (e: object) => void }
        ).onClick?.({ nativeEvent: {} }),
    );
const sent = (path: string, method = 'POST') =>
    calls.filter((c) => c.path === path && c.method === method);

async function withPassword() {
    await render(wrap(<SignIn />));
    await type('sign-in-email', 'nia@example.com');
    await type('sign-in-password', 'a long passphrase');
    await tap('sign-in-submit');
}

describe('the code sent by e-mail', () => {
    beforeEach(() => {
        replies['POST /mobile/auth/login'] = {
            data: { status: 'email_code_required', email_code: challenge() },
        };
    });

    test('a new device: says the app knows the step, then takes the code', async () => {
        replies['POST /mobile/auth/login/email-code'] = { data: session };
        await withPassword();
        await screen.findByTestId('sign-in-email-code');
        expect(sent('/mobile/auth/login')[0]!.supports).toBe('email_code');
        // Nothing the servers without this step would refuse.
        expect(Object.keys(sent('/mobile/auth/login')[0]!.body!)).not.toContain(
            'supports',
        );
        // The system fills it in, or it is pasted with a space.
        const field = screen.getByTestId('sign-in-email-code');
        expect(field.props.textContentType).toBe('oneTimeCode');
        await type('sign-in-email-code', '123 456');
        await tap('sign-in-email-code-submit');
        await waitFor(() =>
            expect(sent('/mobile/auth/login/email-code')).toHaveLength(1),
        );
        expect(sent('/mobile/auth/login/email-code')[0]!.body).toMatchObject({
            token: 'challenge-1',
            code: '123456',
            device: { installation_id: expect.any(String) },
        });
    });

    test('a wrong code stays on the step; an ended attempt starts over', async () => {
        replies['POST /mobile/auth/login/email-code'] = {
            status: 401,
            code: 'EMAIL_CODE_INVALID',
        };
        await withPassword();
        await screen.findByTestId('sign-in-email-code');
        await type('sign-in-email-code', '000000');
        await tap('sign-in-email-code-submit');
        await screen.findByText(/The code is incorrect/);
        replies['POST /mobile/auth/login/email-code'] = {
            status: 401,
            code: 'EMAIL_SIGN_IN_EXPIRED',
        };
        await tap('sign-in-email-code-submit');
        await screen.findByTestId('sign-in-email');
        expect(screen.queryByTestId('sign-in-email-code')).toBeNull();
        await screen.findByText(/sign-in attempt/i);
    });

    test('a mail that did not go out says so and can be sent again', async () => {
        replies['POST /mobile/auth/login'] = {
            data: {
                status: 'email_code_required',
                email_code: challenge({ sent: false }),
            },
        };
        replies['POST /mobile/auth/login/email-code/resend'] = {
            data: challenge({ token: 'challenge-2', resend_at: inSeconds(60) }),
        };
        await withPassword();
        await screen.findByTestId('sign-in-email-code-resend');
        expect(screen.queryByTestId('sign-in-email-code')).toBeNull();
        await tap('sign-in-email-code-resend');
        await screen.findByTestId('sign-in-email-code');
        expect(sent('/mobile/auth/login/email-code/resend')[0]!.body).toEqual({
            token: 'challenge-1',
        });
        // Not again before the time is up.
        expect(
            screen.getByTestId('sign-in-email-code-resend').props
                .accessibilityState.disabled,
        ).toBe(true);
        await tap('sign-in-start-over');
        await screen.findByTestId('sign-in-password');
    });

    test('a wrong clock on the phone never blocks sending for long', () => {
        const now = Date.parse('2026-12-27T10:00:00Z');
        const at = (iso: string) => resendWait({ resend_at: iso }, now);
        expect(at('2026-12-27T10:00:30Z')).toBe(30);
        expect(at('2026-12-27T14:00:00Z')).toBe(60);
        expect(at('2026-12-27T09:00:00Z')).toBe(0);
        expect(at('nonsense')).toBe(0);
    });
});

describe('signing in with a passkey', () => {
    test('uses the system sheet and needs no password or code', async () => {
        sheet.get.mockResolvedValue({ id: 'cred' });
        replies['POST /mobile/auth/passkey/login'] = { data: session };
        await render(wrap(<SignIn />));
        await screen.findByTestId('sign-in-passkey');
        await tap('sign-in-passkey');
        await waitFor(() =>
            expect(sent('/mobile/auth/passkey/login')).toHaveLength(1),
        );
        expect(sheet.get).toHaveBeenCalledWith({ challenge: 'x' });
        expect(sent('/mobile/auth/passkey/login')[0]!.body).toMatchObject({
            ceremony_token: 'cer-1',
            credential: { id: 'cred' },
            device: { installation_id: expect.any(String) },
        });
        expect(sent('/mobile/auth/login')).toHaveLength(0);
    });

    test('closing the sheet is no error; no passkey on the phone is said', async () => {
        await render(wrap(<SignIn />));
        await screen.findByTestId('sign-in-passkey');
        await tap('sign-in-passkey');
        await waitFor(() => expect(sheet.get).toHaveBeenCalledTimes(1));
        await waitFor(() =>
            expect(
                screen.getByTestId('sign-in-passkey').props.accessibilityState
                    .disabled,
            ).toBe(false),
        );
        expect(sent('/mobile/auth/passkey/login')).toHaveLength(0);
        expect(screen.queryByText(/passkey could not/i)).toBeNull();
        sheet.get.mockRejectedValue({ error: 'NoCredentials' });
        await tap('sign-in-passkey');
        await screen.findByText(/no passkey for Messora on this phone/);
    });

    test.each([
        ['the server does not offer them', { passkeys: false }, true],
        ['the server does not know them', {}, true],
        ['the phone cannot', { passkeys: true }, false],
    ])('no button when %s', async (_, caps, supported) => {
        sheet.isSupported.mockReturnValue(supported);
        replies['GET /mobile/auth/capabilities'] = {
            data: {
                workspace: null,
                google: { enabled: false },
                password_reset: true,
                ...caps,
            },
        };
        await render(wrap(<SignIn />));
        await waitFor(() =>
            expect(sent('/mobile/auth/capabilities', 'GET')).toHaveLength(1),
        );
        await act(async () => {});
        expect(screen.queryByTestId('sign-in-passkey')).toBeNull();
        expect(screen.getByTestId('sign-in-email')).toBeTruthy();
    });
});

describe('the offer to add a passkey', () => {
    const shown = { signedIn: true, preferences: { biometricOffered: true } };

    test('once after a password sign-in, and a closed system sheet keeps it open', async () => {
        passwordSignedIn(WS);
        await render(wrap(<PasskeyOffer />, shown));
        await screen.findByTestId('passkey-offer-add', {}, { timeout: 4000 });
        await tapInSheet('passkey-offer-add');
        await waitFor(() => expect(sheet.create).toHaveBeenCalledTimes(1));
        expect(sent('/me/passkeys')).toHaveLength(0);
        expect(screen.getByTestId('passkey-offer-add')).toBeTruthy();
        sheet.create.mockResolvedValue({ id: 'new' });
        await tapInSheet('passkey-offer-add');
        await waitFor(() => expect(sent('/me/passkeys')).toHaveLength(1));
        expect(sent('/me/passkeys')[0]!.body).toMatchObject({
            ceremony_token: 'cer-2',
            credential: { id: 'new' },
        });
        // Said, and never offered again.
        await screen.findByText('Passkey added.');
        await waitFor(async () => {
            const saved = await AsyncStorage.multiGet(
                await AsyncStorage.getAllKeys(),
            );
            expect(JSON.stringify(saved)).toMatch(/passkeyOffered\\*":true/);
        });
    });

    test('not when the account has one, and not after other sign-ins', async () => {
        replies['GET /me/passkeys'] = { data: [passkey] };
        const view = await render(wrap(<PasskeyOffer />, shown));
        await act(async () => {
            await new Promise((r) => setTimeout(r, 50));
        });
        expect(calls).toHaveLength(0); // no password sign-in: asks nothing
        await act(async () => passwordSignedIn(WS));
        await waitFor(() =>
            expect(sent('/me/passkeys', 'GET')).toHaveLength(1),
        );
        await act(async () => {
            await new Promise((r) => setTimeout(r, 1000));
        });
        expect(screen.queryByTestId('passkey-offer-add')).toBeNull();
        await view.unmount();
    });
});

describe('Settings › Security', () => {
    const press = (id: string) =>
        fireEvent(screen.getByTestId(id), 'buttonPress');

    test('adding one asks who it is first when the sign-in is old', async () => {
        sheet.create.mockResolvedValue({ id: 'new' });
        let confirmed = false;
        replies['POST /me/passkeys/options'] = () =>
            confirmed
                ? { data: { ceremony_token: 'cer-2', options: {} } }
                : { status: 403, code: 'REAUTH_REQUIRED' };
        replies['POST /auth/reauth'] = () => {
            confirmed = true;
            return { status: 204 };
        };
        await render(wrap(<SecurityScreen />, { signedIn: true }));
        await screen.findByTestId('passkey-add');
        await press('passkey-add');
        await screen.findByTestId('reauth-value');
        await type('reauth-value', 'a long passphrase');
        await tapInSheet('reauth-submit');
        await waitFor(() => expect(sent('/me/passkeys')).toHaveLength(1));
        expect(sent('/auth/reauth')[0]!.body).toEqual({
            password: 'a long passphrase',
        });
    });

    test('nothing about passkeys where they are not offered', async () => {
        replies['GET /mobile/auth/capabilities'] = {
            data: { workspace: null, google: { enabled: false } },
        };
        await render(wrap(<SecurityScreen />, { signedIn: true }));
        await waitFor(() =>
            expect(sent('/mobile/auth/capabilities', 'GET')).toHaveLength(1),
        );
        await act(async () => {});
        expect(screen.queryByTestId('passkey-add')).toBeNull();
        expect(sent('/me/passkeys', 'GET')).toHaveLength(0);
    });
});

describe('recognised devices', () => {
    test('are listed under the devices, and stay away on older servers', async () => {
        const view = await render(wrap(<DevicesScreen />, { signedIn: true }));
        await waitFor(() =>
            expect(sent('/me/recognized-devices', 'GET')).toHaveLength(1),
        );
        expect(screen.queryByText('Recognised devices')).toBeNull();
        await view.unmount();
        replies['GET /me/recognized-devices'] = {
            data: [
                {
                    id: 'r1',
                    kind: 'web',
                    label: 'Chrome, Windows',
                    current: false,
                    created_at: '2026-12-20T00:00:00Z',
                    last_used_at: '2026-12-26T00:00:00Z',
                    expires_at: '2027-06-20T00:00:00Z',
                },
            ],
        };
        await render(wrap(<DevicesScreen />, { signedIn: true }));
        await screen.findByText('Chrome, Windows');
        expect(screen.getByText('Recognised devices')).toBeTruthy();
    });
});
