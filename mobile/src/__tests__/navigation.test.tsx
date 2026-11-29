import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { ThemeProvider } from '@/design/theme';
import { I18nProvider } from '@/i18n/i18n';
import { AppNavigation } from '@/navigation/app-navigation';
import { moduleAccess, modules } from '@/navigation/modules';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { WorkspaceProvider } from '@/workspace/workspaces';

const routes = [...modules.map((m) => m.key), 'more'].map((name) => ({
    key: `${name}-key`,
    name,
}));

let mockWindow = { width: 390, height: 844 };
jest.mock('@/design/layout', () => {
    const actual = jest.requireActual('@/design/layout');
    return {
        ...actual,
        useLayout: () => actual.layoutFor(mockWindow.width, mockWindow.height),
    };
});

function setWidth(width: number, height: number) {
    mockWindow = { width, height };
}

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

async function renderNav(index: number, locale: 'en' | 'tr' = 'en') {
    const navigateToTab = jest.fn();
    await render(
        wrap(
            <AppNavigation
                state={{ index, routes }}
                descriptors={{}}
                emitter={{ emit: jest.fn() } as never}
                navigateToTab={navigateToTab}
                insets={{ top: 0, left: 0, right: 0, bottom: 0 }}
            />,
            locale,
        ),
    );
    return navigateToTab;
}

beforeEach(() => {
    // The switcher asks the workspace for its appearance; answer offline.
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response('{}', {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
        }),
    );
});
afterEach(() => jest.restoreAllMocks());

const inbox = routes.findIndex((r) => r.name === 'inbox');
const campaigns = routes.findIndex((r) => r.name === 'campaigns');

test('phones: four tabs and More, with the active tab selected', async () => {
    setWidth(390, 844);
    const navigate = await renderNav(inbox);
    expect(screen.getAllByRole('tab')).toHaveLength(5);
    expect(screen.getByTestId('tab-inbox')).toBeSelected();
    await fireEvent.press(screen.getByTestId('tab-contacts'));
    expect(navigate).toHaveBeenCalledWith('contacts-key');
    expect(screen.queryByTestId('nav-campaigns')).toBeNull();
});

test('phones: modules outside the tab bar highlight More', async () => {
    setWidth(390, 844);
    await renderNav(campaigns);
    expect(screen.getByTestId('tab-more')).toBeSelected();
});

test('tablets: a sidebar with every module and the workspace switcher', async () => {
    setWidth(1194, 834);
    const navigate = await renderNav(inbox, 'tr');
    expect(screen.getAllByRole('tab')).toHaveLength(modules.length);
    expect(screen.getByText('Kampanyalar')).toBeTruthy();
    expect(screen.getByTestId('workspace-switcher')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('nav-campaigns'));
    expect(navigate).toHaveBeenCalledWith('campaigns-key');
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
        // Team and developer are open to every member.
        expect(access('team', me([])).visible).toBe(true);
        expect(access('developer', me([])).visible).toBe(true);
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

    test('billing is never a module', () => {
        expect(modules.map((m) => m.key).join(' ')).not.toMatch(
            /billing|plan|invoice|payment/,
        );
    });
});
