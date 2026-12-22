import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import { PresetList } from '@/features/automations/presets';
import { AUTOMATION_RECIPES, shelfOf } from '@/features/market/api';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui/kit';
import { WorkspaceProvider } from '@/workspace/workspaces';

/**
 * The ready automations screen is the Market's shelf of automation packs
 * (category automation-recipes): only those, each opening its Market page,
 * where it installs as in the Market.
 */

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
    useRouter: () => ({ push: mockPush }),
    Stack: { Screen: () => null },
}));

const WS = 'app.messora.tech~t1';

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

const ext = (key: string, name: string, categories: string[], ai = false) => ({
    key,
    name,
    kind: 'content',
    version: '1.0.0',
    free: true,
    featured: false,
    categories,
    summary: `${name} summary`,
    icon_svg: '',
    installed: false,
    offer: {
        state: 'included',
        included_in: [],
        requires: ai ? ['ai-agents'] : [],
        package: null,
    },
});

let catalogue = [
    ext('automation-welcome', 'Welcome new customers', [AUTOMATION_RECIPES]),
    ext('ecommerce-starter', 'E-commerce starter', ['ecommerce', 'content']),
    ext('automation-ai-reply', 'Answer with AI', [AUTOMATION_RECIPES], true),
];

function wrap(children: ReactNode) {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: Infinity } },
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

let paths: string[] = [];

beforeEach(async () => {
    mockPush.mockClear();
    paths = [];
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = new URL((input as Request).url);
        paths.push(url.pathname);
        return json({
            data: url.pathname === '/api/v1/extensions' ? catalogue : [],
            meta: { request_id: 'r' },
        });
    });
});
afterEach(() => jest.restoreAllMocks());

test('shelfOf keeps the extensions of the category, in order', () => {
    expect(shelfOf(catalogue, AUTOMATION_RECIPES).map((e) => e.key)).toEqual([
        'automation-welcome',
        'automation-ai-reply',
    ]);
    expect(shelfOf(catalogue, 'crm')).toEqual([]);
});

test('the shelf lists only the ready automations and opens their Market page', async () => {
    await render(wrap(<PresetList />));
    expect(
        await screen.findByTestId('extension-automation-welcome'),
    ).toBeTruthy();
    expect(screen.getByTestId('extension-automation-ai-reply')).toBeTruthy();
    expect(screen.queryByTestId('extension-ecommerce-starter')).toBeNull();
    // The former preset library is not asked.
    expect(paths).not.toContain('/api/v1/automations/presets');
    fireEvent.press(screen.getByTestId('extension-automation-welcome'));
    expect(mockPush).toHaveBeenCalledWith({
        pathname: '/market/[key]',
        params: { key: 'automation-welcome' },
    });
});

test('without ready automations the shelf says so', async () => {
    catalogue = [catalogue[1]!];
    await render(wrap(<PresetList />));
    expect(await screen.findByTestId('shelf-empty')).toBeTruthy();
    expect(screen.queryByTestId('extension-ecommerce-starter')).toBeNull();
});
