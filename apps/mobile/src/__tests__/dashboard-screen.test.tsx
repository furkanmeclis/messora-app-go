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
import { dashboardKeys, forcePulse } from '@/features/dashboard/api';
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
let extra: Record<string, unknown> = {};
let userName = 'Furkan Demir';
let client: QueryClient;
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
                            name: userName,
                            timezone: 'Europe/Istanbul',
                            mfa_enabled: false,
                            role: { key: 'admin', name: 'Admin' },
                        },
                    },
                    meta,
                });
            case '/api/v1/ops/overview': {
                const data: Record<string, unknown> = {
                    ...overview,
                    ...(withAlerts && { alerts }),
                    ...extra,
                };
                // The API answers only the sections asked for.
                const asked = url.searchParams.get('sections')?.split(',');
                if (asked && !asked.includes('pulse')) delete data.pulse;
                return json({ data, meta });
            }
            case '/api/v1/campaigns/camp1/pause':
                return json({ data: { id: 'camp1' }, meta });
            default:
                return json({ data: [], meta });
        }
    });
}

function wrap(children: ReactNode) {
    client = new QueryClient({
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
    extra = {};
    userName = 'Furkan Demir';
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

test('says what waits, live campaign progress and asks only for its sections', async () => {
    await render(wrap(<DashboardScreen />));
    // One unassigned conversation: one thing waits.
    expect(
        await screen.findByText(
            /^Good (morning|afternoon|evening), Furkan\. 1 thing is waiting for you$/,
        ),
    ).toBeTruthy();
    expect(await screen.findByText('Winter sale')).toBeTruthy();
    // The member's time zone starts "today"; no hourly activity any more.
    const ops = calls.find((r) => r.url.includes('/ops/overview'))!;
    const query = new URL(ops.url).searchParams;
    expect(query.get('tz')).toBe('Europe/Istanbul');
    expect(query.get('sections')).toBe(
        'campaigns,conversations,automations,alerts,pulse',
    );
    expect(
        screen.getByText(
            '50% · 50 of 100 · +90 212 555 01 23 · 8/s · 2 min left',
        ),
    ).toBeTruthy();
    // The sending campaign is the summary under the heading.
    expect(screen.getByText('“Winter sale” is at 50%.')).toBeTruthy();
    // The live state is a line of text, not a header button.
    expect(screen.getByTestId('dashboard-live')).toBeTruthy();
    // No billing or credits anywhere; the old glance cards are gone.
    expect(screen.queryByText(/billing|invoice|credit/i)).toBeNull();
    expect(screen.queryByTestId('glance-inbox')).toBeNull();
    expect(screen.queryByTestId('dashboard-waiting')).toBeNull();

    await fireEvent.press(screen.getByTestId('attention-unassigned'));
    expect(mockPush).toHaveBeenCalledWith('/inbox?filter=unassigned');
    await fireEvent.press(screen.getByTestId('ops-campaign-camp1'));
    expect(mockPush).toHaveBeenCalledWith('/campaigns/camp1');
});

test('shows four figures from the pulse and none when both weeks are zero', async () => {
    extra = {
        pulse: {
            window_days: 7,
            inbound: { value: 120, previous: 100 },
            first_response_seconds: { value: 60, previous: 120 },
            campaign_read_rate: { value: 6400, previous: 6700 },
            ai_only: { value: 3, previous: 1 },
            closed: { value: 9, previous: 7 },
        },
    };
    await render(wrap(<DashboardScreen />));
    expect(await screen.findByTestId('dashboard-figures')).toBeTruthy();
    for (const key of ['inbound', 'firstResponse', 'readRate', 'aiOnly'])
        expect(screen.getByTestId(`figure-${key}`)).toBeTruthy();
    expect(screen.queryByTestId('figure-closed')).toBeNull();
    expect(screen.getByText('Answered by the AI alone')).toBeTruthy();
    expect(screen.getByText('+20%')).toBeTruthy();
    expect(screen.getByText('64%')).toBeTruthy();
});

test('figures are read once a minute, kept in between, and again on demand', async () => {
    extra = {
        pulse: {
            window_days: 7,
            inbound: { value: 120, previous: 100 },
        },
    };
    await render(wrap(<DashboardScreen />));
    expect(await screen.findByTestId('figure-inbound')).toBeTruthy();
    const opsCalls = () => calls.filter((r) => r.url.includes('/ops/overview'));
    const sections = (r: Request) =>
        new URL(r.url).searchParams.get('sections');
    expect(sections(opsCalls()[0]!)).toContain('pulse');

    // A refetch inside the minute leaves pulse out and keeps the figures.
    await act(() => client.invalidateQueries());
    await waitFor(() => expect(opsCalls()).toHaveLength(2));
    expect(sections(opsCalls()[1]!)).not.toContain('pulse');
    await waitFor(() =>
        expect(screen.getByTestId('figure-inbound')).toBeTruthy(),
    );
    expect(screen.getByText('120')).toBeTruthy();

    // Pull to refresh and a re-sync ask for them again.
    forcePulse(client, dashboardKeys.ops(WS, 'Europe/Istanbul'));
    await act(() => client.invalidateQueries());
    await waitFor(() => expect(opsCalls()).toHaveLength(3));
    expect(sections(opsCalls()[2]!)).toContain('pulse');
});

test('without a name the greeting stands alone', async () => {
    userName = ' ';
    await render(wrap(<DashboardScreen />));
    expect(
        await screen.findByText(
            /^Good (morning|afternoon|evening)\. 1 thing is waiting for you$/,
        ),
    ).toBeTruthy();
});

test('an all-zero pulse shows no figures', async () => {
    const zero = { value: 0, previous: 0 };
    extra = {
        pulse: {
            window_days: 7,
            inbound: zero,
            first_response_seconds: zero,
            campaign_read_rate: zero,
            ai_only: zero,
            closed: zero,
        },
    };
    await render(wrap(<DashboardScreen />));
    expect(await screen.findByText('Winter sale')).toBeTruthy();
    expect(screen.queryByTestId('dashboard-figures')).toBeNull();
    expect(screen.queryByTestId(/^figure-/)).toBeNull();
});

test('pauses a sending campaign and reminds about 2FA', async () => {
    await render(wrap(<DashboardScreen />));
    // 2FA is an info row: it never counts as waiting.
    expect(await screen.findByTestId('attention-mfa')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('attention-mfa'));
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
    extra = {
        conversations: {
            ...overview.conversations,
            unassigned: [],
            unassigned_total: 0,
        },
    };
    await render(wrap(<DashboardScreen />));
    expect(await screen.findByTestId('dashboard-calm')).toBeTruthy();
    expect(
        screen.getByText(
            /^Good (morning|afternoon|evening), Furkan\. Nothing is waiting for you$/,
        ),
    ).toBeTruthy();
    expect(screen.queryByTestId('dashboard-activity')).toBeNull();
});
