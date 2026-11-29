import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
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
import { ContactsScreen } from '@/features/contacts/contacts-screen';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui';
import { WorkspaceProvider } from '@/workspace/workspaces';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
    useRouter: () => ({
        push: mockPush,
        back: jest.fn(),
        replace: jest.fn(),
        canGoBack: () => true,
    }),
}));

let mockWidth = 390;
jest.mock('@/design/layout', () => {
    const actual = jest.requireActual('@/design/layout');
    return {
        ...actual,
        useLayout: () => actual.layoutFor(mockWidth, 844),
    };
});

const WS = 'app.messora.tech~t1';

const contact = (id: string, name: string, tags: string[] = []) => ({
    id,
    phone: '+90532123456' + id.slice(-1),
    name,
    profile_name: '',
    email: null,
    attributes: {},
    tags: tags.map((t) => ({ id: t, name: t.toUpperCase(), color: '#123456' })),
    group_ids: [],
    opted_out: false,
    source: 'webhook',
    consent: {
        marketing: { status: 'unknown' },
        service: { status: 'opted_in' },
    },
    created_at: '2026-11-01T00:00:00Z',
    updated_at: '2026-11-01T00:00:00Z',
});

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

let calls: URL[] = [];

function mockApi() {
    calls = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        calls.push(url);
        expect(req.headers.get('Authorization')).toBe('Bearer tok');
        const meta = { request_id: 'r' };
        const one = /^\/api\/v1\/contacts\/(c\d)$/.exec(url.pathname);
        if (one) return json({ data: contact(one[1]!, 'Mehmet Kaya'), meta });
        switch (url.pathname) {
            case '/api/v1/me':
                return json({
                    data: {
                        permissions: ['contacts.read', 'contacts.create'],
                        user: {},
                    },
                    meta,
                });
            case '/api/v1/tags':
                return json({
                    data: [
                        {
                            id: 'vip',
                            name: 'VIP',
                            color: '#f00',
                            contact_count: 1,
                        },
                    ],
                    meta,
                });
            case '/api/v1/contacts': {
                const tag = url.searchParams.get('tag_id');
                const q = url.searchParams.get('q');
                const all = [
                    contact('c1', 'Ayşe Yılmaz', ['vip']),
                    contact('c2', 'Mehmet Kaya'),
                ];
                const data = all.filter(
                    (c) =>
                        (!tag || c.tags.some((t) => t.id === tag)) &&
                        (!q || c.name.includes(q)),
                );
                return json({ data, meta: { ...meta, total: data.length } });
            }
            default:
                return json({ data: [], meta });
        }
    });
}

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

beforeEach(async () => {
    mockPush.mockClear();
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mockApi();
});
afterEach(() => jest.restoreAllMocks());

test('lists contacts, filters by tag and opens a contact on phones', async () => {
    mockWidth = 390;
    await render(wrap(<ContactsScreen />));
    expect(await screen.findByText('Ayşe Yılmaz')).toBeTruthy();
    expect(screen.getByText('Mehmet Kaya')).toBeTruthy();
    expect(screen.getByText('2 contacts')).toBeTruthy();
    // The role may create contacts.
    expect(await screen.findByTestId('contacts-add')).toBeTruthy();

    await fireEvent.press(await screen.findByTestId('contacts-tag-vip'));
    await waitFor(() => expect(screen.queryByText('Mehmet Kaya')).toBeNull());
    expect(calls.some((u) => u.searchParams.get('tag_id') === 'vip')).toBe(
        true,
    );

    await fireEvent.press(screen.getByTestId('contact-row-c1'));
    expect(mockPush).toHaveBeenCalledWith('/contacts/c1');
});

test('searches after typing stops', async () => {
    mockWidth = 390;
    await render(wrap(<ContactsScreen />));
    expect(await screen.findByText('Ayşe Yılmaz')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('contacts-search'), 'Meh');
    // Nothing is sent while typing; the search goes out after a pause.
    expect(calls.some((u) => u.searchParams.get('q') === 'Meh')).toBe(false);
    await waitFor(() => expect(screen.queryByText('Ayşe Yılmaz')).toBeNull(), {
        timeout: 2000,
    });
    expect(screen.getByText('Mehmet Kaya')).toBeTruthy();
    expect(calls.some((u) => u.searchParams.get('q') === 'Meh')).toBe(true);
});

test('tablets keep the list and the selected contact side by side', async () => {
    mockWidth = 1194;
    await render(wrap(<ContactsScreen />));
    expect(
        await screen.findByText('Select a contact to see their details.'),
    ).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('contact-row-c2'));
    expect(mockPush).not.toHaveBeenCalled();
    expect(await screen.findByTestId('contact-detail')).toBeTruthy();
});
