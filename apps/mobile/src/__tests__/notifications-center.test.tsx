import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import { NotificationCenter } from '@/features/notifications/center';
import { NotificationPreferencesScreen } from '@/features/notifications/preferences';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui/kit';
import { WorkspaceProvider } from '@/workspace/workspaces';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
    useRouter: () => ({
        push: mockPush,
        back: jest.fn(),
        replace: jest.fn(),
        canGoBack: () => true,
    }),
    // The native header's buttons, inline.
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
const mockOpen = jest.fn(async () => ({ type: 'opened' }));
jest.mock('expo-web-browser', () => ({
    openBrowserAsync: (...a: unknown[]) => mockOpen(...(a as [])),
}));

const WS = 'acme.messora.tech~t1';
const now = new Date().toISOString();
const items = [
    {
        id: '11111111-1111-4111-8111-111111111111',
        kind: 'conversation.assigned',
        category: 'inbox',
        title: 'Mehmet assigned you a conversation',
        body: 'Ayşe Yılmaz',
        link: '/inbox?status=all&c=22222222-2222-4222-8222-222222222222',
        count: 3,
        read: false,
        read_at: null,
        created_at: now,
        updated_at: now,
    },
    {
        id: '33333333-3333-4333-8333-333333333333',
        kind: 'campaign.finished',
        category: 'campaigns',
        title: 'Black Friday finished',
        body: '',
        link: '/campaigns/44444444-4444-4444-8444-444444444444',
        count: 1,
        read: true,
        read_at: now,
        created_at: now,
        updated_at: now,
    },
];

type Call = { method: string; url: string; auth: string | null };
let calls: Call[] = [];
let bodies: Record<string, unknown>[] = [];

const prefs = {
    events: [
        {
            kind: 'conversation.assigned',
            category: 'inbox',
            in_app: true,
            push: false,
            mobile_push: true,
            email: false,
            locked: ['in_app'],
            defaults: {
                in_app: true,
                push: false,
                mobile_push: true,
                email: false,
            },
        },
    ],
    email_digest: 'immediate',
    email_digest_default: 'hourly',
    mobile_previews: false,
    quiet_hours: { enabled: false, start: '22:00', end: '07:00' },
    timezone: 'Europe/Istanbul',
};

/**
 * A tap inside a native sheet: in tests the sheet's host does not take
 * touches (pointerEvents none), so call the pressable's click handler.
 */
const tapInSheet = (el: { props: { onClick?: (e: object) => void } }) =>
    act(async () => el.props.onClick?.({ nativeEvent: {} }));

function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });
}

beforeEach(async () => {
    calls = [];
    bodies = [];
    mockPush.mockClear();
    mockOpen.mockClear();
    await writeSession(WS, {
        origin: 'https://acme.messora.tech',
        accessToken: 'msa_test',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        if (req.method === 'PUT') bodies.push(JSON.parse(await req.text()));
        calls.push({
            method: req.method,
            url: url.pathname + url.search,
            auth: req.headers.get('Authorization'),
        });
        if (url.pathname.endsWith('/read'))
            return json({
                data: { unread_count: 0, updated: 1 },
                meta: { request_id: 'r' },
            });
        if (url.pathname.endsWith('/notification-preferences'))
            return json({ data: prefs, meta: { request_id: 'r' } });
        if (url.pathname.endsWith('/notifications'))
            return json({
                data: { items, has_more: false, unread_count: 1 },
                meta: { request_id: 'r' },
            });
        return json({ error: { code: 'NOT_FOUND' } }, 404);
    });
});
afterEach(() => jest.restoreAllMocks());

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
                                    host: 'acme.messora.tech',
                                    origin: 'https://acme.messora.tech',
                                    name: 'Acme',
                                    tenantId: 't1',
                                    signedIn: true,
                                    addedAt: now,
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

test('lists notifications by day with the unread count and coalesced ones', async () => {
    await render(wrap(<NotificationCenter />));
    expect(
        await screen.findByText('Mehmet assigned you a conversation'),
    ).toBeTruthy();
    expect(screen.getByText('Black Friday finished')).toBeTruthy();
    // Day headers stick to the top (FlashList draws a copy).
    expect(screen.getAllByText('Today').length).toBeGreaterThan(0);
    expect(screen.getByTestId('notifications-read-all')).toBeTruthy();
    expect(screen.getAllByText('+2 more').length).toBeGreaterThan(0);
    const list = calls.find((c) => c.url.startsWith('/api/v1/notifications'));
    expect(list?.auth).toBe('Bearer msa_test');
});

test('a tap marks it read and opens the conversation in the app', async () => {
    await render(wrap(<NotificationCenter />));
    await fireEvent.press(
        await screen.findByTestId(`notification-${items[0]!.id}`),
    );
    await waitFor(() =>
        expect(
            calls.some(
                (c) =>
                    c.method === 'POST' &&
                    c.url === `/api/v1/notifications/${items[0]!.id}/read`,
            ),
        ).toBe(true),
    );
    expect(mockPush).toHaveBeenCalledWith(
        '/inbox/22222222-2222-4222-8222-222222222222',
        { withAnchor: true },
    );
});

test('a campaign notification opens the campaign in the app', async () => {
    await render(wrap(<NotificationCenter />));
    await fireEvent.press(
        await screen.findByTestId(`notification-${items[1]!.id}`),
    );
    expect(mockPush).toHaveBeenCalledWith(
        '/campaigns/44444444-4444-4444-8444-444444444444',
        { withAnchor: true },
    );
    expect(mockOpen).not.toHaveBeenCalled();
    // Already read: no second read call.
    expect(calls.some((c) => c.url.endsWith('/read'))).toBe(false);
});

test('mark all as read', async () => {
    await render(wrap(<NotificationCenter />));
    await screen.findByText('Black Friday finished');
    await fireEvent.press(screen.getByTestId('notifications-read-all'));
    await waitFor(() =>
        expect(
            calls.some(
                (c) =>
                    c.method === 'POST' &&
                    c.url === '/api/v1/notifications/read-all',
            ),
        ).toBe(true),
    );
});

test('settings save previews at once and a channel from the event sheet', async () => {
    await render(wrap(<NotificationPreferencesScreen />));
    await fireEvent(await screen.findByTestId('prefs-previews'), 'isOnChange', {
        nativeEvent: { isOn: true },
    });
    await waitFor(() =>
        expect(bodies[0]).toMatchObject({ mobile_previews: true }),
    );

    await fireEvent(
        screen.getByTestId('prefs-event-conversation.assigned'),
        'buttonPress',
    );
    // A locked channel cannot change; e-mail can.
    expect(
        screen.getByTestId('prefs-conversation.assigned-in_app').props
            .accessibilityState.disabled,
    ).toBe(true);
    await tapInSheet(screen.getByTestId('prefs-conversation.assigned-email'));
    await waitFor(() => expect(bodies.length).toBe(2));
    const sent = bodies[1] as { events: { kind: string; email: boolean }[] };
    expect(
        sent.events.find((e) => e.kind === 'conversation.assigned')?.email,
    ).toBe(true);
});

test('quiet hours are saved together', async () => {
    await render(wrap(<NotificationPreferencesScreen />));
    await fireEvent(
        await screen.findByTestId('prefs-quiet-enabled'),
        'isOnChange',
        { nativeEvent: { isOn: true } },
    );
    expect(bodies).toHaveLength(0);
    await fireEvent(screen.getByTestId('prefs-quiet-save'), 'buttonPress');
    await waitFor(() =>
        expect(bodies[0]).toMatchObject({
            quiet_hours: { enabled: true, start: '22:00', end: '07:00' },
        }),
    );
});
