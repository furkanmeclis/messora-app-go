import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { ThemeProvider } from '@/design/theme';
import { I18nProvider } from '@/i18n/i18n';
import More from '@/app/(app)/(tabs)/(more)/more';
import {
    hasOraTab,
    moduleAccess,
    moduleHref,
    modules,
    phoneTabs,
} from '@/navigation/modules';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { WorkspaceProvider } from '@/workspace/workspaces';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({
    useRouter: () => ({
        navigate: mockNavigate,
        push: mockNavigate,
        back: jest.fn(),
    }),
}));

function wrap(children: ReactNode, locale: 'en' | 'tr' = 'en') {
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
                                    id: 'acme.messora.tech',
                                    host: 'acme.messora.tech',
                                    origin: 'https://acme.messora.tech',
                                    name: 'Acme',
                                    signedIn: false,
                                    addedAt: '2026-11-29T00:00:00Z',
                                },
                            ],
                            activeId: 'acme.messora.tech',
                        }}
                    >
                        <ThemeProvider>
                            <I18nProvider>{children}</I18nProvider>
                        </ThemeProvider>
                    </WorkspaceProvider>
                </QueryClientProvider>
            </PreferencesProvider>
        </SafeAreaProvider>
    );
}

async function renderMore(locale: 'en' | 'tr' = 'en') {
    await render(wrap(<More />, locale));
}

beforeEach(() => {
    mockNavigate.mockClear();
    // The switcher asks the workspace for its appearance; answer offline.
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response('{}', {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
        }),
    );
});
afterEach(() => jest.restoreAllMocks());

test('More lists every module outside the tab bar and the workspace switcher', async () => {
    await renderMore('tr');
    expect(screen.getByTestId('workspace-switcher')).toBeTruthy();
    // Before /me is known the notifications have the tab, not Ora.
    const tabs = phoneTabs(false);
    for (const m of modules.filter((x) => !tabs.includes(x)))
        expect(screen.getByTestId(`more-${m.key}`)).toBeTruthy();
    // The tabs are not repeated under More.
    for (const m of tabs)
        expect(screen.queryByTestId(`more-${m.key}`)).toBeNull();
    await fireEvent(screen.getByTestId('more-campaigns'), 'buttonPress');
    expect(mockNavigate).toHaveBeenCalledWith('/campaigns');
});

describe('module access', () => {
    const me = (permissions: string[], features?: string[]) => ({
        permissions,
        tenant: features ? { plan: { features } } : undefined,
    });
    const access = (key: string, m: ReturnType<typeof me> | undefined) =>
        moduleAccess(
            modules.find((x) => x.key === key)!,
            m,
        );

    test('before /me loads everything shows and nothing is locked', () => {
        expect(access('audit', undefined)).toEqual({
            visible: true,
            locked: null,
        });
    });

    test('a module needs one of its permissions', () => {
        expect(access('campaigns', me([])).visible).toBe(false);
        expect(access('campaigns', me(['campaigns.read'])).visible).toBe(true);
        expect(access('audit', me(['campaigns.read'])).visible).toBe(false);
        // Team and AI apps are open to every member.
        expect(access('team', me([])).visible).toBe(true);
        expect(access('ai-apps', me([])).visible).toBe(true);
    });

    test('the plan locks a module without hiding it', () => {
        expect(access('assistant', me([], ['public_api'])).locked).toBe(
            'ai_assistant',
        );
        expect(access('assistant', me([], ['ai_assistant'])).locked).toBeNull();
        // Without plan information nothing is locked.
        expect(access('assistant', me([])).locked).toBeNull();
        expect(access('agents', me(['ai.read'], [])).locked).toBe('ai_agents');
    });

    test('Ora has a tab only for who may use it', () => {
        expect(hasOraTab(undefined)).toBe(false);
        expect(hasOraTab(me([], ['ai_assistant']))).toBe(true);
        // Not in the plan, or its extension is not active.
        expect(hasOraTab(me([], ['public_api']))).toBe(false);
        expect(hasOraTab(me([]))).toBe(true);
        expect(moduleHref('assistant', false)).toBe('/assistant');
        expect(moduleHref('assistant', true)).toBe('/ora');
        expect(moduleHref('campaigns', true)).toBe('/campaigns');
    });

    test('billing is never a module', () => {
        expect(modules.map((m) => m.key).join(' ')).not.toMatch(
            /billing|plan|invoice|payment/,
        );
    });
});
