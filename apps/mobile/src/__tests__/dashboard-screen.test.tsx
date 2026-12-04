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
import { DashboardScreen } from '@/features/dashboard/dashboard-screen';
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
        navigate: mockPush,
        back: jest.fn(),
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

let mockWidth = 390;
jest.mock('@/design/layout', () => {
    const actual = jest.requireActual('@/design/layout');
    return {
        ...actual,
        useLayout: () => actual.layoutFor(mockWidth, 844),
    };
});

const WS = 'app.messora.tech~t1';

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

const overview = {
    generated_at: '2026-11-29T12:00:00Z',
    campaigns: {
        counts: {
            running: 1,
            preparing: 0,
            scheduled: 2,
            paused: 0,
            paused_limit: 0,
            paused_spam: 0,
            paused_offer: 0,
            completed_today: 3,
            failed_today: 0,
        },
        queue: [],
        active: [
            {
                id: 'camp1',
                name: 'Winter sale',
                status: 'running',
                priority: 'normal',
                phone_number_id: 'p1',
                display_phone_number: '+90 212 555 01 23',
                total_recipients: 100,
                counts: { sent: 20, delivered: 20, read: 10 },
                cost_micros: 0,
                currency: 'TRY',
                spam_errors: 0,
                send_rate: 8,
                eta_seconds: 120,
            },
        ],
    },
    conversations: {
        awaiting_human: [],
        awaiting_human_total: 0,
        unassigned: [
            {
                conversation_id: 'conv1',
                contact_id: 'k1',
                contact_name: 'Ayşe Yılmaz',
                phone_e164: '+905321234567',
                waiting_since: '2026-11-29T11:00:00Z',
                unread_count: 2,
                owner_type: 'none',
                assignee_id: null,
                assignee_name: null,
            },
        ],
        unassigned_total: 1,
        waiting_reply: [],
        waiting_reply_total: 0,
        ai_active: 4,
        recent_inbound: [],
        recent_outbound: [],
    },
    activity: { hours: [] },
};

const alerts = {
    failed_jobs: 0,
    accounts: [
        {
            account_id: 'a1',
            name: 'Shop',
            status: 'active',
            last_error: null,
            token_warning:
                'This token expires on 2027-01-27. A System User token (Business Settings → System users → Generate token) never expires; replace it before then.',
            token_expires_at: '2027-01-27T00:00:00Z',
        },
    ],
    numbers: [],
    events: [1, 2, 3].map((i) => ({
        id: `e${i}`,
        account_id: 'a1',
        account_name: 'Shop',
        phone_number_id: null,
        display_phone_number: null,
        kind: 'template_change',
        occurred_at: `2026-11-2${i}T10:00:00Z`,
        template: i === 3 ? 'winter' : 'welcome',
        status: i === 3 ? 'REJECTED' : 'APPROVED',
        quality: 'UNKNOWN',
    })),
};

let withAlerts = false;
let calls: Request[] = [];
let permissions = ['campaigns.read', 'campaigns.pause', 'conversations.read'];

function mockApi() {
    calls = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        calls.push(req);
        const url = new URL(req.url);
        const meta = { request_id: 'r' };
        switch (url.pathname) {
            case '/api/v1/me':
                return json({
                    data: {
                        permissions,
                        user: {
                            id: 'u1',
                            name: 'Furkan Demir',
                            timezone: 'Europe/Istanbul',
                            mfa_enabled: false,
                            role: { key: 'admin', name: 'Admin' },
                        },
                    },
                    meta,
                });
            case '/api/v1/ops/overview':
                return json({
                    data: withAlerts ? { ...overview, alerts } : overview,
                    meta,
                });
            case '/api/v1/campaigns/camp1/pause':
                return json({ data: { id: 'camp1' }, meta });
            default:
                return json({ data: [], meta });
        }
    });
}

function wrap(children: ReactNode) {
    const client = new QueryClient({
        defaultOptions: {
            queries: { retry: false, gcTime: Infinity },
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
    withAlerts = false;
    mockPush.mockClear();
    permissions = ['campaigns.read', 'campaigns.pause', 'conversations.read'];
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mockApi();
});
afterEach(() => jest.restoreAllMocks());

test('shows KPIs, live campaign progress and the waiting customers', async () => {
    await render(wrap(<DashboardScreen />));
    expect(await screen.findByText('Hello, Furkan')).toBeTruthy();
    expect(await screen.findByText('Winter sale')).toBeTruthy();
    // The member's time zone starts "today".
    const ops = calls.find((r) => r.url.includes('/ops/overview'))!;
    expect(new URL(ops.url).searchParams.get('tz')).toBe('Europe/Istanbul');
    expect(
        screen.getByText(
            '50% · 50 of 100 · +90 212 555 01 23 · 8/s · 2 min left',
        ),
    ).toBeTruthy();
    expect(screen.getByText('Ayşe Yılmaz')).toBeTruthy();
    // The live state is a line of text, not a header button.
    expect(screen.getByTestId('dashboard-live')).toBeTruthy();
    // No billing or credits anywhere.
    expect(screen.queryByText(/billing|invoice|credit/i)).toBeNull();

    await fireEvent.press(screen.getByText('Ayşe Yılmaz'));
    expect(mockPush).toHaveBeenCalledWith('/inbox/conv1');
    await fireEvent.press(screen.getByTestId('ops-campaign-camp1'));
    expect(mockPush).toHaveBeenCalledWith('/campaigns/camp1');
});

test('pauses a sending campaign and reminds about 2FA', async () => {
    await render(wrap(<DashboardScreen />));
    expect(await screen.findByTestId('dashboard-protect')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('dashboard-protect'));
    expect(mockPush).toHaveBeenCalledWith('/settings/security');

    await fireEvent(
        await screen.findByTestId('ops-pause-camp1'),
        'buttonPress',
    );
    await waitFor(() =>
        expect(
            calls.some(
                (r) =>
                    r.method === 'POST' &&
                    r.url.endsWith('/campaigns/camp1/pause'),
            ),
        ).toBe(true),
    );
});

test('hides the pause button without the permission', async () => {
    permissions = ['campaigns.read'];
    await render(wrap(<DashboardScreen />));
    expect(await screen.findByText('Winter sale')).toBeTruthy();
    expect(screen.queryByTestId('ops-pause-camp1')).toBeNull();
});

test('says what Meta reported in sentences, and apart from it the good news', async () => {
    withAlerts = true;
    permissions = [...permissions, 'channels.read', 'templates.read'];
    await render(wrap(<DashboardScreen />));
    expect(
        await screen.findByText('The access token expires on 27 January 2027'),
    ).toBeTruthy();
    expect(screen.getByText('Template rejected: winter')).toBeTruthy();
    // The same news twice is one row with a count, outside the to-do list.
    expect(screen.getAllByText('Template approved: welcome')).toHaveLength(1);
    expect(screen.getByText(/2 times/)).toBeTruthy();
    expect(screen.queryByText(/template_change/)).toBeNull();

    await fireEvent.press(screen.getByText('Template rejected: winter'));
    expect(mockPush).toHaveBeenCalledWith('/templates');
});

test('a calm day says so instead of listing zeros', async () => {
    await render(wrap(<DashboardScreen />));
    expect(await screen.findByTestId('dashboard-calm')).toBeTruthy();
    expect(screen.queryByTestId('dashboard-activity')).toBeNull();
});
