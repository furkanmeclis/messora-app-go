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
import { CampaignDetail } from '@/features/campaigns/campaign-detail';
import { CampaignsScreen } from '@/features/campaigns/campaigns-screen';
import { CampaignWizard } from '@/features/campaigns/wizard';
import { AnalyticsScreen } from '@/features/analytics/analytics-screen';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui/kit';
import { WorkspaceProvider } from '@/workspace/workspaces';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
    useFocusEffect: (effect: () => void | (() => void)) =>
        jest
            .requireActual<typeof import('react')>('react')
            .useEffect(effect, [effect]),
    useRouter: () => ({
        push: mockPush,
        back: jest.fn(),
        replace: jest.fn(),
        canGoBack: () => true,
    }),
    // The native header's options: render the buttons inline.
    Stack: {
        Screen: ({
            options,
        }: {
            options?: {
                headerLeft?: () => ReactNode;
                headerRight?: () => ReactNode;
            };
        }) => {
            const { View } = jest.requireActual('react-native');
            return (
                <View>
                    {options?.headerLeft?.()}
                    {options?.headerRight?.()}
                </View>
            );
        },
    },
}));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-sharing', () => ({}));
jest.mock('expo-audio', () => ({
    useAudioPlayer: () => ({ play: jest.fn(), pause: jest.fn() }),
    useAudioPlayerStatus: () => ({ playing: false }),
}));
jest.mock('expo-video', () => ({
    useVideoPlayer: () => ({}),
    VideoView: () => null,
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

const campaign = (id: string, name: string, status: string, extra = {}) => ({
    id,
    name,
    status,
    phone_number_id: 'pn1',
    template_name: 'winter_sale',
    template_language: 'tr',
    template_params: {},
    audience: { all: true },
    window_size: 0,
    total_recipients: 100,
    counts: { a_sent: 40, a_delivered: 30, a_read: 10, a_failed: 2 },
    priority: 'normal',
    created_at: '2026-11-20T10:00:00Z',
    updated_at: '2026-11-20T10:00:00Z',
    ...extra,
});

/** The analysis by the query, for the tests of the activity over time. */
let mockActivity: ((q: URLSearchParams) => unknown) | null = null;

const analytics = {
    counts: {},
    metrics: [
        { key: 'audience', source: 'system', value: 100 },
        { key: 'sent', source: 'meta', value: 90 },
        { key: 'delivered', source: 'meta', value: 80 },
        { key: 'read', source: 'meta', value: 40 },
        { key: 'replied', source: 'system', value: 12 },
        { key: 'positive', source: 'system', value: 6 },
    ],
    rates: {
        sent: 0.9,
        delivery: 0.888,
        read: 0.5,
        reply: 0.15,
        positive: 0.075,
        negative: 0,
        opt_out: 0,
    },
    currency: 'USD',
    cost_estimate: '0',
    priced: 0,
    unpriced: 0,
    cost_breakdown: [],
    reconciled: [],
    number_quality: 'GREEN',
    template_status: 'APPROVED',
    template_quality: 'GREEN',
    timeline: [],
    classes: { reached: 90, temporary: 10 },
    hourly: [],
    quick_replies: [],
    ai_cost: [],
};

const forecast = {
    total: 3,
    eligible: 3,
    warned: 0,
    blocked: 0,
    blocked_reasons: [],
    category: 'marketing',
    capacity: {},
    cost: {
        currency: 'USD',
        amount: '0.15',
        priced: 3,
        free: 0,
        not_in_rate_card: 0,
        by_country: [],
    },
    duration_seconds: 40,
    finish_at: '2030-01-01T10:00:00Z',
    start_at: '2030-01-01T09:59:20Z',
    generated_at: '2030-01-01T09:59:20Z',
    // Meta has not reported the number's limit: the default applies.
    limit: {
        tier: '',
        limit: 250,
        assumed: true,
        used: 249,
        in_flight: 0,
        remaining: 1,
        counting: 3,
        windows: 2,
    },
    rates: { status: 'insufficient_history' },
    expected: {},
};

const rate = (count: number, attempts: number) => ({
    attempts,
    count,
    rate_pct: attempts ? (100 * count) / attempts : null,
});
const sums = (attempts: number, deferred: number) => ({
    attempts,
    deferred: rate(deferred, attempts),
    marketing_off: rate(3, attempts),
    spam_limited: rate(0, attempts),
    opted_out: rate(1, attempts),
});
/** The signals of campaign protection, with what stopped the campaign. */
const healthOf = (over: Record<string, unknown> = {}) => ({
    enabled: true,
    window: 200,
    min_attempts: 50,
    since: '2030-01-01T10:00:00Z',
    totals: sums(100, 2),
    signals: [
        {
            key: 'number_quality',
            level: 'ok',
            stops: true,
            rate: null,
            judged: null,
            threshold_pct: null,
            value: 'GREEN',
            start_value: 'GREEN',
        },
        {
            key: 'deferred',
            level: 'ok',
            stops: false,
            rate: rate(2, 100),
            judged: rate(2, 100),
            threshold_pct: 10,
            value: null,
            start_value: null,
        },
    ],
    history: { enough: false, campaigns: 1, needed: 2, totals: null },
    timeline_unit: 'hour',
    timeline: [],
    stops: [],
    ...over,
});
let health = healthOf();
/** What campaign c4 looks like: stopped by campaign protection. */
const stoppedBy = (severity: string, detail: Record<string, unknown>) =>
    healthOf({
        stops: [
            {
                rule: detail.rule,
                severity,
                detail,
                paused_at: '2030-01-01T11:00:00Z',
                resumed_at: null,
            },
        ],
    });

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

type Call = { method: string; url: URL; body: unknown };
let calls: Call[] = [];
let permissions: string[] = [];

/** What starting campaign id was asked with. */
const startsOf = (id: string) =>
    calls
        .filter((c) => c.url.pathname === `/api/v1/campaigns/${id}/start`)
        .map((c) => c.body);
/** The suggested start of campaign c5, a draft an API key left. */
let suggestedAt = '';
/** Meta moved the template of campaign c2 to marketing. */
let moved = false;

/** The template's buttons with their automations. */
let buttons: object[] = [];

function mockApi() {
    buttons = [];
    calls = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        const text = req.method === 'GET' ? '' : await req.clone().text();
        calls.push({
            method: req.method,
            url,
            body: text ? JSON.parse(text) : undefined,
        });
        const meta = { request_id: 'r' };
        const p = url.pathname.replace('/api/v1', '');
        const action = /^\/campaigns\/(c\d)\/(start|pause|resume|cancel)$/.exec(
            p,
        );
        if (p.endsWith('/button-automations'))
            return json({ data: { run: false, frozen: false, buttons }, meta });
        if (
            p === '/campaigns/c2/start' &&
            moved &&
            !text.includes('confirmed_category')
        )
            return json(
                {
                    error: {
                        code: 'TEMPLATE_CATEGORY_CHANGED',
                        message: 'Meta moved the template.',
                        details: [
                            ['approved_category', 'UTILITY'],
                            ['current_category', 'MARKETING'],
                            ['approved_cost', '1.62'],
                            ['current_cost', '19.62'],
                            ['currency', 'USD'],
                            ['eligible', '1800'],
                        ].map(([field, message]) => ({
                            field,
                            code: 'category',
                            message,
                        })),
                    },
                    meta,
                },
                409,
            );
        if (action) {
            const status = {
                start: 'running',
                pause: 'paused',
                resume: 'running',
                cancel: 'cancelled',
            }[action[2]!];
            return json({
                data: campaign(action[1]!, 'Winter sale', status!),
                meta,
            });
        }
        if (/^\/campaigns\/c\d\/health$/.test(p))
            return json({ data: health, meta });
        if (p === '/campaigns/c5')
            return json({
                data: campaign('c5', 'From the CRM', 'draft', {
                    suggested_start_at: suggestedAt,
                    created_by_api_key: { id: 'k1', name: 'CRM key' },
                }),
                meta,
            });
        if (p === '/campaigns/c4')
            return json({
                data: {
                    ...campaign('c4', 'Stopped one', 'paused'),
                    paused_reason: 'spam_protection',
                },
                meta,
            });
        if (/^\/campaigns\/c\d\/recipients\/search$/.test(p))
            return json({
                data: [
                    {
                        id: 'r1',
                        name: 'Ayşe',
                        phone: '+905321234567',
                        state: 'queued',
                        unreached_class: 'undeliverable',
                        error_code: '131026',
                        error_title: 'Message undeliverable',
                    },
                ],
                meta: { ...meta, total: 1 },
            });
        if (/^\/campaigns\/c\d\/analytics$/.test(p))
            return json({
                data: mockActivity ? mockActivity(url.searchParams) : analytics,
                meta,
            });
        if (/^\/campaigns\/c\d\/forecast$/.test(p))
            return json({ error: { code: 'NOT_FOUND' }, meta }, 404);
        if (/^\/campaigns\/c\d\/breakdown$/.test(p))
            return json({ data: [], meta });
        const plan = /^\/campaigns\/(c\d)\/resend-plan$/.exec(p);
        if (plan) {
            const body = JSON.parse(text);
            return json({
                data: campaign(
                    plan[1]!,
                    'Autumn sale',
                    body.mode === 'off' ? 'completed' : 'running',
                    { resend_plan: body },
                ),
                meta,
            });
        }
        if (p === '/campaigns/c7')
            return json({
                data: {
                    ...campaign('c7', 'Moved one', 'paused'),
                    paused_reason: 'template_category_changed',
                    category_change: {
                        approved_category: 'UTILITY',
                        current_category: 'MARKETING',
                        source: 'pricing',
                        found_at: '2030-01-01T11:00:00Z',
                        ready: true,
                        spent: '1.200000',
                        currency: 'USD',
                        remaining: 1800,
                        eligible: 900,
                        remaining_cost: '9.810000',
                        remaining_cost_before: '1.620000',
                    },
                },
                meta,
            });
        const one = /^\/campaigns\/(c\d)$/.exec(p);
        if (one?.[1] === 'c8')
            return json({
                data: campaign('c8', 'Autumn sale', 'running', {
                    counts: {
                        recipients: 100,
                        a_sent: 100,
                        a_pending: 11,
                        a_failed: 0,
                        failed: 11,
                        recipients_retry: 11,
                    },
                    progress: {
                        total: 100,
                        done: 89,
                        pending: 0,
                        retry_waiting: 11,
                        percent: 100,
                        resends_only: true,
                        next_retry_at: new Date(
                            Date.now() + 20 * 3600_000,
                        ).toISOString(),
                        retry_ready_at: new Date(
                            Date.now() + 21 * 3600_000,
                        ).toISOString(),
                    },
                    resend_plan: {
                        mode: 'auto',
                        at: null,
                        attempts: 2,
                        until: null,
                    },
                }),
                meta,
            });
        if (one)
            return json({
                data:
                    one[1] === 'c2'
                        ? campaign('c2', 'Draft one', 'draft')
                        : one[1] === 'c3'
                          ? campaign('c3', 'Spring sale', 'running', {
                                send_rate: 5,
                                eta_seconds: 0,
                                counts: {
                                    recipients: 100,
                                    a_sent: 100,
                                    a_pending: 11,
                                    a_failed: 0,
                                    failed: 11,
                                    recipients_retry: 11,
                                },
                            })
                          : campaign(one[1]!, 'Winter sale', 'running'),
                meta,
            });
        switch (p) {
            case '/me':
                return json({ data: { permissions, user: {} }, meta });
            case '/campaigns':
                if (req.method === 'POST')
                    return json(
                        { data: campaign('c9', 'New', 'draft'), meta },
                        201,
                    );
                return json({
                    data: [
                        campaign('c1', 'Winter sale', 'running', {
                            started_at: new Date(
                                Date.now() - 3600_000,
                            ).toISOString(),
                        }),
                        campaign('c2', 'Draft one', 'draft'),
                    ],
                    meta,
                });
            case '/channels/phone-numbers':
                return json({
                    data: [
                        {
                            id: 'pn1',
                            account_id: 'acc1',
                            account_name: 'Acme',
                            display_phone_number: '+90 212 555 01 23',
                            verified_name: 'Acme',
                            is_default: true,
                            phone_number_id: '1',
                        },
                    ],
                    meta,
                });
            case '/tags':
                return json({
                    data: [
                        {
                            id: 'vip',
                            name: 'VIP',
                            color: '#f00',
                            contact_count: 3,
                        },
                    ],
                    meta,
                });
            case '/templates':
                return json({
                    data: [
                        {
                            id: 'tpl1',
                            account_id: 'acc1',
                            name: 'winter_sale',
                            language: 'tr',
                            category: 'MARKETING',
                            status: 'APPROVED',
                            parameter_format: 'POSITIONAL',
                            rejected_reason: '',
                            components: [{ type: 'BODY', text: 'Hi {{1}}' }],
                        },
                        {
                            id: 'tpl2',
                            account_id: 'acc1',
                            name: 'new_season',
                            language: 'tr',
                            category: 'MARKETING',
                            status: 'APPROVED',
                            parameter_format: 'POSITIONAL',
                            rejected_reason: '',
                            components: [
                                { type: 'HEADER', format: 'IMAGE' },
                                { type: 'BODY', text: 'It is here' },
                            ],
                            files: [
                                {
                                    asset_id: 'as1',
                                    kind: 'image',
                                    name: 'season.jpg',
                                },
                            ],
                        },
                    ],
                    meta,
                });
            case '/contacts':
                return json({
                    data: [
                        {
                            id: 'k1',
                            name: 'Ayşe Yılmaz',
                            phone: '+905321234567',
                            attributes: {},
                        },
                    ],
                    meta: { ...meta, total: 3 },
                });
            case '/campaigns/forecast':
                return json({ data: forecast, meta });
            case '/campaigns/preflight':
                return json({
                    data: {
                        category: 'marketing',
                        unknown_marketing: 'allow',
                        total: 3,
                        eligible: 3,
                        warned: 0,
                        blocked: 0,
                        hard_blocked: 0,
                        blocked_reasons: [],
                        warned_reasons: [],
                    },
                    meta,
                });
            default:
                return json({ data: [], meta });
        }
    });
}

const clients: QueryClient[] = [];

function wrap(children: ReactNode) {
    const client = new QueryClient({
        defaultOptions: {
            queries: { retry: false, gcTime: Infinity },
            mutations: { gcTime: Infinity },
        },
    });
    clients.push(client);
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
    health = healthOf();
    moved = false;
    permissions = [
        'campaigns.read',
        'campaigns.create',
        'campaigns.start',
        'campaigns.pause',
        'campaigns.delete',
        'contacts.read',
        'templates.read',
    ];
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mockApi();
});
afterEach(() => {
    for (const c of clients.splice(0)) c.clear();
    jest.restoreAllMocks();
});

test('lists campaigns with their status and opens one on phones', async () => {
    mockWidth = 390;
    await render(wrap(<CampaignsScreen />));
    expect(await screen.findByText('Winter sale')).toBeTruthy();
    expect(screen.getByText('Draft one')).toBeTruthy();
    expect(screen.getAllByText('Sending').length).toBeGreaterThan(0);
    expect(screen.getAllByText('42 of 100 handled').length).toBe(1);
    // The result, with the panel's shares: delivered of sent, read of delivered.
    expect(
        screen.getByTestId('campaign-row-c1').props.accessibilityLabel,
    ).toMatch(/All contacts · 100 recipients.*Delivered 75%, Read 33.3%/);
    expect(await screen.findByTestId('campaigns-add')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('campaigns-status-draft'));
    await waitFor(() =>
        expect(
            calls.some((c) => c.url.searchParams.get('status') === 'draft'),
        ).toBe(true),
    );
    // "Ongoing" is several statuses at once.
    await fireEvent.press(screen.getByTestId('campaigns-status-ongoing'));
    await waitFor(() =>
        expect(
            calls
                .map((c) => c.url.searchParams.get('status'))
                .filter((x) => x && x !== 'draft'),
        ).toEqual(['preparing', 'running', 'paused', 'paused_limit']),
    );
    await fireEvent.press(screen.getByTestId('campaigns-status-all'));
    await fireEvent.press(await screen.findByTestId('campaign-row-c1'));
    expect(mockPush).toHaveBeenCalledWith('/campaigns/c1');
});

test('tablets show the selected campaign beside the list', async () => {
    mockWidth = 1194;
    await render(wrap(<CampaignsScreen />));
    expect(
        await screen.findByText('Select a campaign to see its progress.'),
    ).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('campaign-row-c1'));
    expect(mockPush).not.toHaveBeenCalled();
    expect(await screen.findByTestId('campaign-detail')).toBeTruthy();
});

test('a running campaign shows live stats, failed recipients and pauses', async () => {
    mockWidth = 390;
    await render(wrap(<CampaignDetail id="c1" />));
    expect(await screen.findByTestId('campaign-progress')).toBeTruthy();
    expect(screen.getByTestId('result-read').props.accessibilityLabel).toMatch(
        /^Read, 10, 33.3%/,
    );
    // Meta's code in words, and the reasons by size.
    expect(await screen.findByTestId('failed-r1')).toBeTruthy();
    expect(screen.getByText(/the number may not be on WhatsApp/)).toBeTruthy();
    expect(await screen.findByTestId('unreached-temporary')).toBeTruthy();
    // The message with its values, as one of the recipients got it.
    expect(await screen.findByTestId('campaign-message')).toBeTruthy();
    const search = calls.find((c) => c.url.pathname.endsWith('/search'));
    expect(search?.body).toMatchObject({
        filter: { status: ['failed', 'rejected', 'blocked'] },
    });

    await fireEvent.press(await screen.findByTestId('campaign-pause'));
    await waitFor(() =>
        expect(
            calls.some(
                (c) =>
                    c.method === 'POST' &&
                    c.url.pathname === '/api/v1/campaigns/c1/pause',
            ),
        ).toBe(true),
    );
    expect(await screen.findByTestId('campaign-resume')).toBeTruthy();
});

const resumed = () =>
    calls.some((c) => c.url.pathname === '/api/v1/campaigns/c4/resume');

test('a danger stop says why with its numbers and asks before going on', async () => {
    mockWidth = 390;
    health = stoppedBy('danger', {
        rule: 'opt_out_rate',
        scope: 'window',
        count: 6,
        attempts: 200,
        rate_pct: 3,
        threshold_pct: 2,
    });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(wrap(<CampaignDetail id="c4" />));
    expect(await screen.findByTestId('protection-danger')).toBeTruthy();
    expect(
        await screen.findByText(
            /6 of the last 200 people opted out after this campaign: 3%, threshold 2%/,
        ),
    ).toBeTruthy();
    // No comparison is made up without enough earlier campaigns.
    expect(screen.getByText(/Not enough earlier campaigns/)).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('campaign-resume'));
    expect(alert).toHaveBeenCalledWith(
        'Resume despite the danger sign?',
        expect.stringContaining('6 of the last 200'),
        expect.anything(),
        expect.any(Object),
    );
    expect(resumed()).toBe(false);
    alert.mock.calls[0]![2]![1]!.onPress!();
    await waitFor(() => expect(resumed()).toBe(true));
});

test('a campaign whose template moved shows the costs and asks before going on', async () => {
    mockWidth = 390;
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(wrap(<CampaignDetail id="c7" />));
    expect(
        await screen.findByText(/Category: Utility → Marketing/),
    ).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('campaign-resume'));
    expect(alert).toHaveBeenCalledWith(
        'Meta changed the template’s category',
        expect.stringMatching(
            /People left: 1,800[^]*Estimated cost of the rest: US\$1\.62 → US\$9\.81[^]*marketing consent/,
        ),
        expect.anything(),
        expect.any(Object),
    );
    const resume = () =>
        calls.find((c) => c.url.pathname === '/api/v1/campaigns/c7/resume');
    expect(resume()).toBeUndefined();
    alert.mock.calls[0]![2]![1]!.onPress!();
    await waitFor(() =>
        expect(resume()?.body).toEqual({ confirmed_category: 'MARKETING' }),
    );
});

test('a stop because Meta put messages off is a warning and goes on at once', async () => {
    mockWidth = 390;
    health = stoppedBy('warning', {
        rule: 'deferred_rate',
        scope: 'campaign',
        count: 30,
        attempts: 200,
        rate_pct: 15,
        threshold_pct: 10,
    });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(wrap(<CampaignDetail id="c4" />));
    expect(await screen.findByTestId('protection-warning')).toBeTruthy();
    expect(screen.queryByTestId('protection-danger')).toBeNull();
    await fireEvent.press(await screen.findByTestId('campaign-resume'));
    await waitFor(() => expect(resumed()).toBe(true));
    expect(alert).not.toHaveBeenCalled();
});

test('a running campaign warns when Meta puts off many messages', async () => {
    mockWidth = 390;
    health = healthOf({
        totals: sums(200, 28),
        signals: [
            {
                key: 'deferred',
                level: 'warning',
                stops: false,
                rate: rate(28, 200),
                judged: rate(28, 200),
                threshold_pct: 10,
                value: null,
                start_value: null,
            },
        ],
        history: {
            enough: true,
            campaigns: 4,
            needed: 2,
            totals: sums(1000, 20),
        },
    });
    await render(wrap(<CampaignDetail id="c1" />));
    expect(await screen.findByTestId('protection-warning')).toBeTruthy();
    expect(
        screen.getByText(
            /This campaign 14%, your 4 earlier campaigns together 2%/,
        ),
    ).toBeTruthy();
    expect(screen.getByTestId('health-deferred').props.accessibilityLabel).toBe(
        'Put off by Meta (131049), 14% · 28 of 200 people, Warning',
    );
});

test('a draft starts after confirmation', async () => {
    mockWidth = 390;
    await render(wrap(<CampaignDetail id="c2" />));
    await fireEvent.press(await screen.findByTestId('campaign-start'));
    expect(startsOf('c2')).toEqual([]);
    await tapInSheet('campaign-start-confirm');
    // What the person saw, now.
    await waitFor(() =>
        expect(startsOf('c2')).toEqual([
            { unchanged_since: '2026-11-20T10:00:00Z' },
        ]),
    );
});

test('a draft with button automations asks whether they run', async () => {
    mockWidth = 390;
    buttons = [
        {
            button_text: 'Yes',
            state: 'ready',
            automation_id: 'a1',
            automation_name: 'Details',
            pressed: 0,
            started: 0,
        },
        {
            button_text: 'No',
            state: 'deleted',
            automation_name: 'Goodbye',
            pressed: 0,
            started: 0,
        },
    ];
    await render(wrap(<CampaignDetail id="c2" />));
    await fireEvent.press(await screen.findByTestId('campaign-start'));
    expect(await screen.findByText('Yes → Details')).toBeTruthy();
    expect(screen.getByText(/^No → Goodbye \(.*deleted/)).toBeTruthy();
    // Nothing starts without an answer.
    await tapInSheet('campaign-start-confirm');
    expect(await screen.findByTestId('buttons-missing')).toBeTruthy();
    expect(startsOf('c2')).toEqual([]);
    await tapInSheet('buttons-yes');
    await tapInSheet('campaign-start-confirm');
    await waitFor(() =>
        expect(startsOf('c2')).toEqual([
            {
                run_button_automations: true,
                unchanged_since: '2026-11-20T10:00:00Z',
            },
        ]),
    );
});

test('a draft whose template moved starts only for the confirmed category', async () => {
    mockWidth = 390;
    moved = true;
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(wrap(<CampaignDetail id="c2" />));
    await fireEvent.press(await screen.findByTestId('campaign-start'));
    await tapInSheet('campaign-start-confirm');
    await waitFor(() =>
        expect(alert).toHaveBeenCalledWith(
            'Meta changed the template’s category',
            expect.stringMatching(/Utility[^]*Marketing[^]*US\$19\.62/),
            expect.anything(),
            expect.any(Object),
        ),
    );
    expect(startsOf('c2')).toHaveLength(1);
    alert.mock.calls[0]![2]![1]!.onPress!();
    await waitFor(() =>
        expect(startsOf('c2')[1]).toEqual({
            confirmed_category: 'MARKETING',
            unchanged_since: '2026-11-20T10:00:00Z',
        }),
    );
});

test('a draft from the API opens with its suggested start chosen', async () => {
    mockWidth = 390;
    suggestedAt = new Date(Date.now() + 26 * 3600_000).toISOString();
    await render(wrap(<CampaignDetail id="c5" />));
    expect(await screen.findByText('CRM key')).toBeTruthy();
    expect(screen.getByText(/^Suggested start: /)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('campaign-start'));
    await tapInSheet('campaign-start-confirm');
    await waitFor(() =>
        expect(startsOf('c5')).toEqual([
            {
                scheduled_at: suggestedAt,
                unchanged_since: '2026-11-20T10:00:00Z',
            },
        ]),
    );
});

test('a suggested start that is over is said and not chosen', async () => {
    mockWidth = 390;
    suggestedAt = new Date(Date.now() - 3600_000).toISOString();
    await render(wrap(<CampaignDetail id="c5" />));
    await fireEvent.press(await screen.findByTestId('campaign-start'));
    expect(await screen.findByTestId('suggested-passed')).toBeTruthy();
    await tapInSheet('campaign-start-confirm');
    await waitFor(() =>
        expect(startsOf('c5')).toEqual([
            { unchanged_since: '2026-11-20T10:00:00Z' },
        ]),
    );
});

test('the header menu on phones runs the same controls', async () => {
    mockWidth = 390;
    await render(wrap(<CampaignDetail id="c1" header />));
    expect(await screen.findByTestId('campaign-menu')).toBeTruthy();
    const item = screen.container.queryAll(
        (n) => n.props.label === 'Pause' || n.props.title === 'Pause',
    )[0];
    expect(item).toBeTruthy();
    await fireEvent(screen.getByTestId('campaign-menu'), 'pressAction', {
        nativeEvent: { event: 'pause' },
    });
    await waitFor(() =>
        expect(
            calls.some(
                (c) =>
                    c.method === 'POST' &&
                    c.url.pathname === '/api/v1/campaigns/c1/pause',
            ),
        ).toBe(true),
    );
});

test('a step opens the next one only when it is complete', async () => {
    mockWidth = 390;
    await render(
        wrap(<CampaignWizard onDone={jest.fn()} onCancel={jest.fn()} />),
    );
    expect(await screen.findByTestId('wizard-number-pn1')).toBeTruthy();
    expect(screen.queryByTestId('wizard-name-error')).toBeNull();
    await fireEvent.press(screen.getByTestId('wizard-next'));
    // Still on the first step, with the reason at the field.
    expect(await screen.findByTestId('wizard-name-error')).toBeTruthy();
    expect(screen.queryByTestId('wizard-back')).toBeNull();
    // Typing takes the message away and Next works.
    await fireEvent.changeText(
        screen.getByTestId('wizard-name'),
        'Winter sale',
    );
    expect(screen.queryByTestId('wizard-name-error')).toBeNull();
    await fireEvent.press(screen.getByTestId('wizard-next'));
    expect(await screen.findByTestId('wizard-back')).toBeTruthy();
    // Nothing chosen: the section says so.
    await fireEvent.press(screen.getByTestId('wizard-next'));
    expect(await screen.findByTestId('wizard-audience-error')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('wizard-back'));
    expect(await screen.findByTestId('wizard-name')).toBeTruthy();
});

test('with only resends left the sending reads as done', async () => {
    mockWidth = 390;
    await render(wrap(<CampaignDetail id="c3" />));
    const bar = await screen.findByTestId('campaign-progress');
    expect(bar.props.accessibilityValue).toMatchObject({
        now: 100,
        text: '89 of 89 handled',
    });
    expect(screen.getByText('Sent, resends waiting')).toBeTruthy();
    expect(screen.queryByText('Sending')).toBeNull();
    expect(screen.getByTestId('campaign-resends')).toBeTruthy();
    expect(screen.getByText('11 people are tried again later')).toBeTruthy();
    // No rate and no time left; pausing is still possible.
    expect(screen.queryByText(/left$|messages\/s/)).toBeNull();
    // The button waits for the member's permissions.
    expect(await screen.findByTestId('campaign-pause')).toBeTruthy();
    // A server without plans: nothing to change.
    expect(screen.queryByTestId('campaign-resend-plan')).toBeNull();
});

test('the later tries are planned, or the campaign ended', async () => {
    mockWidth = 390;
    await render(wrap(<CampaignDetail id="c8" />));
    expect(await screen.findByTestId('campaign-resend-plan')).toHaveTextContent(
        /24 hours after they were put off · at most 2 more tries/,
    );
    const sent = () =>
        calls.filter((c) => c.url.pathname.endsWith('/c8/resend-plan'));
    await fireEvent.press(await screen.findByTestId('resend-change'));
    await tapInSheet('resend-at');
    expect(await screen.findByTestId('resend-at-time')).toBeTruthy();
    await tapInSheet('resend-save');
    await waitFor(() => expect(sent()).toHaveLength(1));
    const body = sent()[0]!.body as { mode: string; at: string };
    expect(sent()[0]!.method).toBe('PUT');
    expect(body).toMatchObject({ mode: 'at', attempts: 2 });
    // Meta's day for the last of them, not a day from now.
    const ahead = Date.parse(body.at) - Date.now();
    expect(ahead).toBeGreaterThan(20.9 * 3600_000);
    expect(ahead).toBeLessThan(21.1 * 3600_000);
});

test('without the right to start the plan is only shown', async () => {
    permissions = ['campaigns.read'];
    await render(wrap(<CampaignDetail id="c8" />));
    expect(await screen.findByTestId('campaign-resend-plan')).toBeTruthy();
    expect(screen.queryByTestId('resend-change')).toBeNull();
});

test('viewers see no controls', async () => {
    permissions = ['campaigns.read'];
    await render(wrap(<CampaignDetail id="c1" />));
    expect(await screen.findByTestId('campaign-progress')).toBeTruthy();
    expect(screen.queryByTestId('campaign-pause')).toBeNull();
});

/** A press inside a sheet: its host takes no touches in tests. */
const tapInSheet = async (testID: string) => {
    const node = await screen.findByTestId(testID);
    await act(async () => {
        node.props.onClick?.({ nativeEvent: {} });
    });
};

test('the wizard asks for the variables and starts after confirmation', async () => {
    mockWidth = 390;
    const onDone = jest.fn();
    const alert = jest
        .spyOn(Alert, 'alert')
        .mockImplementation((_t, _m, buttons) => buttons?.[1]?.onPress?.());
    await render(wrap(<CampaignWizard onDone={onDone} onCancel={jest.fn()} />));
    await fireEvent.changeText(
        await screen.findByTestId('wizard-name'),
        'Winter sale',
    );
    expect(await screen.findByTestId('wizard-number-pn1')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('wizard-continue'));

    // Who receives it: the kind as a card, then the tag in it.
    await fireEvent.press(await screen.findByTestId('wizard-kind-tag'));
    await fireEvent.press(await screen.findByTestId('wizard-audience-vip'));
    expect(await screen.findByText('About 3 contacts')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('wizard-continue'));

    await fireEvent.press(await screen.findByTestId('template-pick-tpl1'));
    expect(await screen.findByTestId('template-preview')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('wizard-continue'));

    // The variable in its sentence; nothing goes on without a value.
    expect(await screen.findByTestId('sentence-body:1')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('wizard-continue'));
    expect(await screen.findByTestId('slot-body:1-error')).toBeTruthy();
    // A field picked by its name, with what a real contact has in it.
    await fireEvent.press(screen.getByTestId('slot-body:1-pick'));
    await tapInSheet('field-first_name');
    await waitFor(() =>
        expect(screen.getByTestId('sentence-body:1')).toHaveTextContent(
            /Hi\s+Ayşe/,
        ),
    );
    await fireEvent.changeText(
        screen.getByTestId('slot-body:1-fallback'),
        'there',
    );
    await fireEvent.press(screen.getByTestId('wizard-continue'));

    // The last look: who gets it and what Meta charges.
    expect(await screen.findByTestId('preflight-eligible')).toBeTruthy();
    expect(await screen.findByText('US$0.15')).toBeTruthy();
    expect(
        screen.getByTestId('forecast-limit').props.accessibilityLabel,
    ).toMatch(/needs 2 24-hour windows.*at most 250 people a day/s);
    // Meta may put marketing messages off: the usual plan is chosen.
    expect(screen.getByTestId('resend-plan-fields')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('wizard-send'));
    expect(alert).toHaveBeenCalled();
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const create = calls.find(
        (c) => c.method === 'POST' && c.url.pathname === '/api/v1/campaigns',
    );
    expect(create?.body).toEqual({
        name: 'Winter sale',
        phone_number_id: 'pn1',
        audience: { tag_id: 'vip' },
        template_name: 'winter_sale',
        template_language: 'tr',
        template_params: {
            body: ['{{first_name}}'],
            fallback: { first_name: 'there' },
        },
    });
    expect(
        calls.some((c) => c.url.pathname === '/api/v1/campaigns/c9/start'),
    ).toBe(true);
});

test.each([
    ['nothing', undefined, 'season.jpg'],
    // The offer brings the image: the template's own does not replace it.
    ['an offer with an image', { image_asset_id: 'as2' }, 'Choose a photo'],
])('the template’s own file is chosen with %s', async (_, offer, shown) => {
    mockWidth = 390;
    await render(
        wrap(
            <CampaignWizard
                initial={{
                    name: 'Season',
                    ...(offer
                        ? {
                              offer: {
                                  id: 'o1',
                                  title: 'Sale',
                                  ...offer,
                              } as never,
                          }
                        : {}),
                }}
                onDone={jest.fn()}
                onCancel={jest.fn()}
            />,
        ),
    );
    expect(await screen.findByTestId('wizard-number-pn1')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('wizard-continue'));
    await fireEvent.press(await screen.findByTestId('wizard-kind-tag'));
    await fireEvent.press(await screen.findByTestId('wizard-audience-vip'));
    await fireEvent.press(screen.getByTestId('wizard-continue'));
    await fireEvent.press(await screen.findByTestId('template-pick-tpl2'));
    await screen.findByTestId('template-preview');
    await fireEvent.press(screen.getByTestId('wizard-continue'));
    // Its own step stays, so that it can be changed.
    expect(await screen.findByTestId('slot-media')).toHaveTextContent(
        new RegExp(shown),
    );
});

test('analytics sums the period and opens one campaign', async () => {
    mockWidth = 390;
    await render(wrap(<AnalyticsScreen />));
    const kpi = await screen.findByTestId('analytics-kpi-delivered');
    expect(kpi.props.accessibilityLabel).toBe('Delivered: 75%, 30 of 40');
    // Only what started: the draft is not part of it.
    expect(screen.queryByTestId('analytics-row-c2')).toBeNull();

    // The chart says its highest column, and steps through the others.
    const chart = screen.getByTestId('analytics-sent');
    expect(chart.props.accessibilityValue.text).toMatch(/: 40$/);
    await fireEvent(chart, 'accessibilityAction', {
        nativeEvent: { actionName: 'decrement' },
    });
    expect(
        screen.getByTestId('analytics-sent').props.accessibilityValue.text,
    ).toMatch(/: 0$/);

    await fireEvent.press(screen.getByTestId('analytics-row-c1'));
    expect(await screen.findByTestId('analytics-unreached')).toBeTruthy();
    expect(
        screen.getByTestId('analytics-kpi-read').props.accessibilityLabel,
    ).toBe('Read: 50%, 40 of 80');
    // Nothing to show for these: no section, no row of dashes.
    expect(screen.queryByTestId('analytics-forecast')).toBeNull();
    expect(screen.queryByTestId('analytics-hourly')).toBeNull();
    expect(screen.queryByText('Cost')).toBeNull();
});

test('analytics of a campaign that was not sent says so', async () => {
    mockWidth = 390;
    await render(wrap(<AnalyticsScreen initialId="c2" />));
    expect(await screen.findByTestId('analytics-not-sent')).toBeTruthy();
    expect(screen.queryByTestId('analytics-headline')).toBeNull();
});

const zero = { sent: 0, delivered: 0, read: 0, replied: 0, failed: 0 };
const activity = (q: URLSearchParams) => ({
    ...analytics,
    series: {
        interval: q.get('interval') === '10m' ? '10m' : '5m',
        range: q.get('range') === 'all' ? 'all' : 'first_day',
        timezone: 'Asia/Kathmandu',
        from: '2026-11-20T10:15:00Z',
        to: '2026-11-20T10:30:00Z',
        first_at: '2026-11-20T10:16:00Z',
        last_at: '2026-11-20T10:29:00Z',
        intervals: [
            { interval: '5m', points: 3 },
            { interval: '10m', points: 2 },
        ],
        ranges: ['first_day', 'all', 'custom'],
        points: [
            { ...zero, at: '2026-11-20T10:15:00Z', sent: 5, failed: 1 },
            { ...zero, at: '2026-11-20T10:20:00Z' },
            { ...zero, at: '2026-11-20T10:25:00Z', sent: 2, read: 3 },
        ],
        before: zero,
        total: { ...zero, sent: 7, read: 4, failed: 1 },
    },
});

test('a campaign over time: measures, cumulative and what is outside', async () => {
    mockWidth = 390;
    mockActivity = activity;
    await render(wrap(<AnalyticsScreen initialId="c1" />));
    const chart = await screen.findByTestId('analytics-series');
    const value = () =>
        screen.getByTestId('analytics-series').props.accessibilityValue.text;
    expect(screen.getByText('Every 5 minutes')).toBeTruthy();
    expect(screen.queryByTestId('analytics-hourly')).toBeNull();
    // The highest interval, on the workspace's clock.
    expect(value()).toMatch(
        /16:00–16:05: Sent 5, Delivered 0, Read 0, Replied 0, Failed 1$/,
    );
    const step = (actionName: string) =>
        fireEvent(chart, 'accessibilityAction', {
            nativeEvent: { actionName },
        });
    await step('increment');
    expect(value()).toMatch(/Sent 0, .*Failed 0$/);
    await step('increment');
    await fireEvent.press(screen.getByTestId('activity-cumulative'));
    expect(value()).toMatch(/Sent 7, .*Read 3, .*Failed 1$/);
    await fireEvent.press(screen.getByTestId('analytics-time-failed'));
    expect(value()).not.toMatch(/Failed/);
    expect(screen.getByText(/Outside this period: Read 1/)).toBeTruthy();
    expect(screen.getByText(/Kathmandu/)).toBeTruthy();
    expect(
        calls.some(
            (c) =>
                c.url.pathname.endsWith('/c1/analytics') &&
                c.url.searchParams.get('interval') === 'auto' &&
                c.url.searchParams.get('range') === 'first_day',
        ),
    ).toBe(true);

    // Another interval; the numbers stay when it cannot be read.
    await fireEvent(screen.getByTestId('activity-interval'), 'pressAction', {
        nativeEvent: { event: '10m' },
    });
    expect(await screen.findByText('Every 10 minutes')).toBeTruthy();
    mockActivity = () => {
        throw new Error('down');
    };
    await fireEvent(screen.getByTestId('activity-range'), 'pressAction', {
        nativeEvent: { event: 'all' },
    });
    expect(screen.getByTestId('analytics-series')).toBeTruthy();
    expect(screen.getByTestId('analytics-headline')).toBeTruthy();
    // The dates of a period of one's own.
    await fireEvent(screen.getByTestId('activity-range'), 'pressAction', {
        nativeEvent: { event: 'custom' },
    });
    expect(screen.getByTestId('activity-from')).toBeTruthy();
    mockActivity = activity;
    await fireEvent.press(screen.getByTestId('activity-apply'));
    await waitFor(() =>
        expect(
            calls.some(
                (c) =>
                    c.url.searchParams.get('range') === 'custom' &&
                    c.url.searchParams.get('from') === '2026-11-20T10:15:00Z',
            ),
        ).toBe(true),
    );
    mockActivity = null;
});

test('a server without the series keeps the hours it knows', async () => {
    mockWidth = 390;
    mockActivity = () => ({
        ...analytics,
        hourly: [
            { ...zero, hour: '2026-11-20T10:00:00Z', read: 4 },
            { ...zero, hour: '2026-11-20T12:00:00Z', read: 1 },
        ],
    });
    await render(wrap(<AnalyticsScreen initialId="c1" />));
    const chart = await screen.findByTestId('analytics-hourly');
    expect(chart.props.accessibilityValue.text).toMatch(/: 4$/);
    expect(screen.queryByTestId('analytics-activity')).toBeNull();
    mockActivity = null;
});
