import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    act,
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
    describeUserAgent,
    privacyPolicyUrl,
} from '@/features/settings/common';
import { DevicesScreen, browserSessions } from '@/features/settings/devices';
import { SettingsHome } from '@/features/settings/home';
import { ProfileScreen, profileChanges } from '@/features/settings/profile';
import { searchZones } from '@/features/settings/time-zones';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui/kit';
import { WorkspaceProvider } from '@/workspace/workspaces';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
    useRouter: () => ({
        push: jest.fn(),
        back: mockBack,
        replace: jest.fn(),
        canGoBack: () => true,
    }),
    // The native header's options: render the buttons inline.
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

/** Text drawn by native (Expo UI) views, which keep it in a prop. */
const nativeTexts = () =>
    screen.container
        .queryAll((n) => typeof n.props.text === 'string')
        .map((n) => n.props.text as string);
const mockOpen = jest.fn();
jest.mock('expo-web-browser', () => ({
    openBrowserAsync: (url: string) => mockOpen(url),
}));
jest.mock('expo-updates', () => ({
    isEnabled: false,
    runtimeVersion: 'abc',
    channel: 'preview',
    isEmbeddedLaunch: true,
    checkForUpdateAsync: jest.fn(),
    fetchUpdateAsync: jest.fn(),
    reloadAsync: jest.fn(),
}));

/**
 * A tap inside a native sheet: in tests the sheet's host does not take
 * touches (pointerEvents none), so call the pressable's click handler.
 */
const tapInSheet = (el: { props: { onClick?: (e: object) => void } }) =>
    act(async () => el.props.onClick?.({ nativeEvent: {} }));

describe('settings helpers', () => {
    it('sends only what changed in the profile', () => {
        const user = {
            name: 'Ayşe',
            locale: 'tr',
            timezone: 'Europe/Istanbul',
        };
        expect(
            profileChanges(user, {
                name: ' Ayşe ',
                locale: 'tr',
                timezone: 'Europe/Istanbul',
            }),
        ).toEqual({});
        expect(
            profileChanges(user, {
                name: 'Ayşe Yılmaz',
                locale: 'en',
                timezone: 'Europe/Berlin ',
            }),
        ).toEqual({
            name: 'Ayşe Yılmaz',
            locale: 'en',
            timezone: 'Europe/Berlin',
        });
    });

    it('names browsers', () => {
        expect(
            describeUserAgent(
                'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
            ),
        ).toBe('Safari · macOS');
        expect(
            describeUserAgent(
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0',
            ),
        ).toBe('Edge · Windows');
        expect(describeUserAgent(null)).toBeNull();
    });

    it('lists browser sessions only, the current one first', () => {
        const s = (id: string, over: Record<string, unknown> = {}): never =>
            ({
                id,
                current: false,
                created_at: '',
                expires_at: '',
                last_seen_at: '2026-11-20T00:00:00Z',
                device: null,
                ...over,
            }) as never;
        expect(
            browserSessions([
                s('a'),
                s('b', { last_seen_at: '2026-11-28T00:00:00Z' }),
                s('app', {
                    device: {
                        id: 'd',
                        name: 'iPhone',
                        platform: 'ios',
                        app_version: '1',
                    },
                }),
                s('c', { current: true }),
            ]).map((x: { id: string }) => x.id),
        ).toEqual(['c', 'b', 'a']);
    });
});

const WS = 'acme.messora.tech~t1';
let calls: { method: string; path?: string; body?: unknown }[] = [];

function wrap(children: ReactNode, locale: 'en' | 'tr') {
    const client = new QueryClient({
        defaultOptions: {
            queries: { retry: false, gcTime: Infinity },
            // No garbage-collection timers left behind after the test.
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
            <PreferencesProvider initial={{ ...defaultPreferences, locale }}>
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

beforeEach(async () => {
    await writeSession(WS, {
        origin: 'https://acme.messora.tech',
        accessToken: 'msa_test',
    });
    calls = [];
    mockBack.mockClear();
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        const text = req.method === 'GET' ? '' : await req.text();
        calls.push({
            method: req.method,
            path: url.pathname,
            body: text ? JSON.parse(text) : undefined,
        });
        const lists: Record<string, unknown[]> = {
            '/api/v1/me/devices': [
                {
                    id: 'd1',
                    name: 'iPhone 17',
                    platform: 'ios',
                    os_version: 'iOS 26.1',
                    app_version: '1.0.0',
                    locale: 'tr',
                    push: true,
                    current: true,
                    created_at: '2026-11-20T00:00:00Z',
                    last_seen_at: '2026-11-30T00:00:00Z',
                },
                {
                    id: 'd2',
                    name: 'Pixel 9',
                    platform: 'android',
                    os_version: 'Android 16',
                    app_version: '1.0.0',
                    locale: 'tr',
                    push: false,
                    current: false,
                    created_at: '2026-11-20T00:00:00Z',
                    last_seen_at: '2026-11-29T00:00:00Z',
                },
            ],
            '/api/v1/me/sessions': [],
        };
        if (req.method === 'DELETE') return new Response(null, { status: 204 });
        if (lists[url.pathname])
            return new Response(
                JSON.stringify({
                    data: lists[url.pathname],
                    meta: { request_id: 'r' },
                }),
                {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' },
                },
            );
        const body = url.pathname.endsWith('/me')
            ? {
                  data: {
                      mfa_required: false,
                      permissions: ['settings.read'],
                      session: { id: 's', expires_at: '' },
                      user: {
                          id: 'u1',
                          name: 'Ayşe Yılmaz',
                          email: 'ayse@acme.com',
                          locale: 'tr',
                          timezone: 'Europe/Istanbul',
                          mfa_enabled: true,
                          status: 'active',
                          created_at: '',
                          role: { key: 'agent', name: 'Agent' },
                      },
                  },
                  meta: { request_id: 'r' },
              }
            : { error: { code: 'NOT_FOUND' } };
        return new Response(JSON.stringify(body), {
            status: url.pathname.endsWith('/me') ? 200 : 404,
            headers: { 'Content-Type': 'application/json' },
        });
    });
});
afterEach(() => jest.restoreAllMocks());

test('settings show the account, the workspace row for the role and sign-out, never billing', async () => {
    await render(wrap(<SettingsHome />, 'tr'));
    await waitFor(() =>
        expect(nativeTexts()).toContain('ayse@acme.com\nTemsilci'),
    );
    expect(screen.getByTestId('settings-workspace')).toBeTruthy();
    expect(nativeTexts()).toContain('Bu cihazda çıkış yap');
    expect(nativeTexts()).toContain('Tüm cihazlarda çıkış yap');
    expect(
        nativeTexts().filter((x) =>
            /fatura|\bplan(?!da)|billing|ödeme|abonelik/i.test(x),
        ),
    ).toEqual([]);
});

test('settings open the privacy policy in the language of the app', async () => {
    const view = await render(wrap(<SettingsHome />, 'tr'));
    await fireEvent(screen.getByTestId('settings-privacy'), 'buttonPress');
    expect(mockOpen).toHaveBeenLastCalledWith(
        'https://messora.tech/legal/privacy-policy',
    );
    await view.unmount();
    expect(privacyPolicyUrl('de')).toBe(
        'https://messora.tech/de/legal/privacy-policy',
    );
});

test('a time zone is picked by a city in any language and saved', async () => {
    await render(wrap(<ProfileScreen />, 'en'));
    await fireEvent(
        await screen.findByTestId('profile-timezone'),
        'buttonPress',
    );
    await fireEvent.changeText(
        await screen.findByTestId('zone-search'),
        'almanya',
    );
    await tapInSheet(await screen.findByTestId('zone-Europe/Berlin'));
    expect(nativeTexts()).toContain('Berlin');
    expect(screen.getByTestId('profile-save')).toBeEnabled();
    await fireEvent.press(screen.getByTestId('profile-save'));
    await waitFor(() =>
        expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
            timezone: 'Europe/Berlin',
        }),
    );
});

test('time zones are found by country, old names and offsets', () => {
    const now = new Date('2026-01-15T12:00:00Z');
    expect(searchZones('istanbul', 'en', now)[0]).toBe('Europe/Istanbul');
    expect(searchZones('Kolkata', 'en', now)).toContain('Asia/Calcutta');
    expect(searchZones('GMT+3', 'en', now)).toContain('Europe/Istanbul');
    expect(searchZones('+3', 'en', now)).not.toContain('Europe/Berlin');
    expect(searchZones('zzzz', 'en', now)).toEqual([]);
});

test('the profile validates inline and saves from the header', async () => {
    await render(wrap(<ProfileScreen />, 'en'));
    const name = await screen.findByTestId('profile-name');
    // Nothing changed yet: Save is off.
    expect(screen.getByTestId('profile-save')).toBeDisabled();
    await fireEvent(name, 'textChange', { nativeEvent: { value: ' ' } });
    expect(screen.queryByTestId('profile-name-error')).toBeNull();
    // Saving an empty name says so at the field and sends nothing.
    await fireEvent.press(screen.getByTestId('profile-save'));
    expect(await screen.findByTestId('profile-name-error')).toBeTruthy();
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);
    await fireEvent(name, 'textChange', {
        nativeEvent: { value: 'Ayşe Y.' },
    });
    expect(screen.queryByTestId('profile-name-error')).toBeNull();
    await fireEvent.press(screen.getByTestId('profile-save'));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    const patch = calls.find((c) => c.method === 'PATCH');
    expect(patch?.body).toEqual({ name: 'Ayşe Y.' });
});

test('devices list this one and sign others out by their accessibility action', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
        buttons?.find((b) => b.style === 'destructive')?.onPress?.();
    });
    await render(wrap(<DevicesScreen />, 'en'));
    const other = await screen.findByTestId('device-d2');
    expect(screen.getByTestId('device-d1')).toBeTruthy();
    // This device has nothing to sign out.
    expect(screen.getByTestId('device-d1').props.accessibilityActions).toEqual(
        [],
    );
    await fireEvent(other, 'accessibilityAction', {
        nativeEvent: { actionName: 'revoke' },
    });
    await waitFor(() =>
        expect(
            calls.some(
                (c) =>
                    c.method === 'DELETE' && c.path === '/api/v1/me/devices/d2',
            ),
        ).toBe(true),
    );
});
