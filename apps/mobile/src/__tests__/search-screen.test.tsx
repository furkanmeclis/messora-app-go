import {
    QueryClient,
    QueryClientProvider,
    onlineManager,
} from '@tanstack/react-query';
import {
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import { SearchScreen } from '@/features/search/search-screen';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { WorkspaceProvider } from '@/workspace/workspaces';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
    useRouter: () => ({ push: mockPush }),
    // The native header's search bar as a field and a cancel button.
    Stack: {
        Screen: ({
            options,
        }: {
            options?: {
                headerSearchBarOptions?: {
                    onChangeText: (e: {
                        nativeEvent: { text: string };
                    }) => void;
                    onCancelButtonPress: () => void;
                };
            };
        }) => {
            const { Pressable, TextInput, View } =
                jest.requireActual('react-native');
            const bar = options?.headerSearchBarOptions;
            if (!bar) return null;
            return (
                <View>
                    <TextInput
                        testID="search-input"
                        onChangeText={(text: string) =>
                            bar.onChangeText({ nativeEvent: { text } })
                        }
                    />
                    <Pressable
                        testID="search-clear"
                        onPress={bar.onCancelButtonPress}
                    />
                </View>
            );
        },
    },
}));
const mockOpen = jest.fn(async () => ({ type: 'opened' }));
jest.mock('expo-web-browser', () => ({
    openBrowserAsync: (...a: unknown[]) => mockOpen(...(a as [])),
}));

const C = '0193a1b2-0000-7000-8000-000000000001';
const WS = 'app.messora.tech~t1';

const results = {
    data: {
        query: 'ayşe',
        engine: 'database',
        quick_actions: [
            {
                key: 'new_campaign',
                title: 'New campaign',
                url: '/campaigns/new',
                locked: true,
            },
        ],
        groups: [
            {
                type: 'contacts',
                total: 3,
                hits: [
                    {
                        id: C,
                        type: 'contacts',
                        title: 'Ayşe Yılmaz',
                        subtitle: '+90 532 123 45 67',
                        url: `/contacts/${C}`,
                        highlights: {
                            title: [{ start: 0, length: 4 }],
                            subtitle: [],
                        },
                    },
                ],
            },
            {
                type: 'templates',
                total: 1,
                hits: [
                    {
                        id: 't1',
                        type: 'templates',
                        title: 'ayse_welcome',
                        url: '/templates?id=t1',
                        highlights: { title: [], subtitle: [] },
                    },
                ],
            },
        ],
    },
    meta: { request_id: 'r' },
};

function wrap(children: ReactNode) {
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
                            <I18nProvider>{children}</I18nProvider>
                        </ThemeProvider>
                    </WorkspaceProvider>
                </QueryClientProvider>
            </PreferencesProvider>
        </SafeAreaProvider>
    );
}

let fetchMock: jest.SpyInstance;
beforeEach(async () => {
    onlineManager.setOnline(true);
    mockPush.mockClear();
    mockOpen.mockClear();
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'msa_test',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    const me = {
        data: {
            permissions: ['conversations.read', 'campaigns.read'],
            user: {
                id: 'u1',
                name: 'A',
                role: { key: 'agent', name: 'Agent' },
            },
        },
    };
    const conversations = {
        data: [
            {
                id: C,
                contact: { id: C, phone: '+905320000000', name: 'Burak Kaya' },
                last_message: { direction: 'inbound', body: 'Merhaba' },
            },
        ],
        meta: {},
    };
    fetchMock = jest
        .spyOn(globalThis, 'fetch')
        .mockImplementation(async (input) => {
            const path = new URL((input as Request).url).pathname;
            return new Response(
                JSON.stringify(
                    path.endsWith('/me')
                        ? me
                        : path.endsWith('/conversations')
                          ? conversations
                          : results,
                ),
                {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' },
                },
            );
        });
});
afterEach(() => jest.restoreAllMocks());

test('starts with the latest conversations and the parts of the app', async () => {
    await render(wrap(<SearchScreen />));
    expect(await screen.findByText('Burak Kaya')).toBeTruthy();
    // Only what the role may open.
    expect(screen.getByTestId('shortcut-campaigns')).toBeTruthy();
    expect(screen.queryByTestId('shortcut-automations')).toBeNull();
    await fireEvent.press(screen.getByText('Burak Kaya'));
    expect(mockPush).toHaveBeenCalledWith(`/inbox/${C}`);
});

test('shows grouped and highlighted results', async () => {
    await render(wrap(<SearchScreen />));
    await fireEvent.changeText(screen.getByTestId('search-input'), 'a');
    expect(screen.getByText('Type at least 2 characters.')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('search-input'), 'ayşe');
    await waitFor(() =>
        expect(screen.getByTestId('search-results')).toBeTruthy(),
    );
    const req = fetchMock.mock.calls
        .map(([r]) => r as Request)
        .find((r) => r.url.includes('/search?'))!;
    expect(req.url).toContain('/api/v1/search?');
    expect(new URL(req.url).searchParams.get('q')).toBe('ayşe');
    expect(req.headers.get('Authorization')).toBe('Bearer msa_test');
    // The kinds the app knows; without asking it gets only the first ones.
    expect(new URL(req.url).searchParams.get('types')?.split(',')).toEqual(
        expect.arrayContaining([
            'contacts',
            'groups',
            'phone_numbers',
            'help_articles',
        ]),
    );
    expect(screen.getByText('Contacts · 1 of 3')).toBeTruthy();
    expect(screen.getByText('Templates')).toBeTruthy();
    expect(screen.getByText('Ayşe')).toBeTruthy(); // the highlighted part
    // A locked quick action is shown without a way to buy anything.
    expect(
        screen.getByText('New campaign · Not part of your workspace’s plan'),
    ).toBeTruthy();
    expect(screen.queryByText(/upgrade|billing|plan’s price/i)).toBeNull();
});

test('opens contacts and modules natively', async () => {
    await render(wrap(<SearchScreen />));
    await fireEvent.changeText(screen.getByTestId('search-input'), 'ayşe');
    await waitFor(() =>
        expect(screen.getByTestId('search-results')).toBeTruthy(),
    );
    await fireEvent.press(screen.getByTestId('search-hit-contacts'));
    expect(mockPush).toHaveBeenCalledWith(`/contacts/${C}`, {
        withAnchor: true,
    });
    await fireEvent.press(screen.getByTestId('search-action-message'));
    expect(mockPush).toHaveBeenCalledWith(`/inbox/new?contact=${C}`, {
        withAnchor: true,
    });
    await fireEvent.press(screen.getByTestId('search-hit-templates'));
    expect(mockPush).toHaveBeenCalledWith('/templates', { withAnchor: true });
    // The search is remembered once it led somewhere.
    await fireEvent.press(screen.getByTestId('search-clear'));
    await waitFor(() =>
        expect(screen.getAllByTestId('recent-search')).toHaveLength(1),
    );
    expect(screen.getByText('ayşe')).toBeTruthy();
});

test('opens a help article in the browser', async () => {
    const url = 'https://messora.tech/en/help/campaigns';
    const answer = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input: Request) =>
        input.url.includes('/search?')
            ? new Response(
                  JSON.stringify({
                      data: {
                          ...results.data,
                          groups: [
                              {
                                  type: 'help_articles',
                                  total: 1,
                                  hits: [
                                      {
                                          id: C,
                                          type: 'help_articles',
                                          title: 'Campaigns',
                                          url,
                                          highlights: {
                                              title: [],
                                              subtitle: [],
                                          },
                                      },
                                  ],
                              },
                          ],
                      },
                      meta: { request_id: 'r' },
                  }),
                  {
                      status: 200,
                      headers: { 'Content-Type': 'application/json' },
                  },
              )
            : answer(input),
    );
    await render(wrap(<SearchScreen />));
    await fireEvent.changeText(screen.getByTestId('search-input'), 'campaigns');
    await waitFor(() =>
        expect(screen.getByTestId('search-hit-help_articles')).toBeTruthy(),
    );
    await fireEvent.press(screen.getByTestId('search-hit-help_articles'));
    expect(mockOpen).toHaveBeenCalledWith(url);
    expect(mockPush).not.toHaveBeenCalled();
});

test('says so when nothing matches', async () => {
    const answer = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input: Request) =>
        input.url.includes('/search?')
            ? new Response(
                  JSON.stringify({
                      data: { ...results.data, groups: [], quick_actions: [] },
                      meta: { request_id: 'r' },
                  }),
                  {
                      status: 200,
                      headers: { 'Content-Type': 'application/json' },
                  },
              )
            : answer(input),
    );
    await render(wrap(<SearchScreen />));
    await fireEvent.changeText(screen.getByTestId('search-input'), 'zzz');
    await waitFor(() =>
        expect(screen.getByText('Nothing found for “zzz”')).toBeTruthy(),
    );
});

test('a server that does not know a kind yet is asked without naming them', async () => {
    const answer = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input: Request) =>
        input.url.includes('/search?') && input.url.includes('types=')
            ? new Response(
                  JSON.stringify({
                      error: { code: 'VALIDATION_ERROR', message: 'types' },
                  }),
                  {
                      status: 422,
                      headers: { 'Content-Type': 'application/json' },
                  },
              )
            : answer(input),
    );
    await render(wrap(<SearchScreen />));
    await fireEvent.changeText(screen.getByTestId('search-input'), 'ayşe');
    await waitFor(() =>
        expect(screen.getByText('Contacts · 1 of 3')).toBeTruthy(),
    );
});
