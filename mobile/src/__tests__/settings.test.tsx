import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import { describeUserAgent } from '@/features/settings/common';
import { browserSessions } from '@/features/settings/devices';
import { SettingsHome } from '@/features/settings/home';
import { profileChanges } from '@/features/settings/profile';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui';
import { WorkspaceProvider } from '@/workspace/workspaces';

jest.mock('expo-router', () => ({
    useRouter: () => ({
        push: jest.fn(),
        back: jest.fn(),
        replace: jest.fn(),
        canGoBack: () => true,
    }),
}));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));
jest.mock('expo-updates', () => ({
    isEnabled: false,
    runtimeVersion: 'abc',
    channel: 'preview',
    isEmbeddedLaunch: true,
    checkForUpdateAsync: jest.fn(),
    fetchUpdateAsync: jest.fn(),
    reloadAsync: jest.fn(),
}));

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
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = new URL((input as Request).url);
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
    expect(await screen.findByText('ayse@acme.com · Agent')).toBeTruthy();
    expect(screen.getByTestId('settings-workspace')).toBeTruthy();
    expect(screen.getByText('Bu cihazda çıkış yap')).toBeTruthy();
    expect(screen.getByText('Tüm cihazlarda çıkış yap')).toBeTruthy();
    expect(
        screen.queryByText(/fatura|\bplan(?!da)|billing|ödeme|abonelik/i),
    ).toBeNull();
});
