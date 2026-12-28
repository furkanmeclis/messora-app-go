import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react-native';
import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import { AnalyticsScreen } from '@/features/analytics/analytics-screen';
import { CampaignDetail } from '@/features/campaigns/campaign-detail';
import { CampaignsScreen } from '@/features/campaigns/campaigns-screen';
import { EMPTY_SELECTION } from '@/features/campaigns/compare';
import { CompareScreen } from '@/features/campaigns/compare-screen';
import { CampaignWizard } from '@/features/campaigns/wizard';
import { I18nProvider } from '@/i18n/i18n';
import { routeForPath } from '@/navigation/deep-links';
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
    // The native header's options: render the title and buttons inline.
    Stack: {
        Screen: ({
            options,
        }: {
            options?: { title?: string; headerRight?: () => ReactNode };
        }) => {
            const { Text, View } = jest.requireActual('react-native');
            return (
                <View>
                    <Text>{options?.title}</Text>
                    {options?.headerRight?.()}
                </View>
            );
        },
    },
}));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-sharing', () => ({
    isAvailableAsync: jest.fn(async () => true),
    shareAsync: jest.fn(async () => undefined),
}));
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
        useLayout: () => actual.layoutFor(mockWidth, 1024),
    };
});

const WS = 'app.messora.tech~t1';
const uuid = (n: number) => `019a8c2e-4f1b-7a21-9c3d-5e7a100000${10 + n}`;
const PRICED = uuid(1);
const UNPRICED = uuid(2);

const label = (id: string, name: string, group = '', campaigns = 1) => ({
    id,
    name,
    color: 'blue',
    group,
    campaigns,
});
const ref = ({ id, name, color, group }: ReturnType<typeof label>) => ({
    id,
    name,
    color,
    group,
});
let labels: ReturnType<typeof label>[] = [];

const campaign = (id: string, name: string, extra = {}) => ({
    id,
    name,
    status: 'completed',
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
    started_at: '2026-11-20T10:00:00Z',
    labels: [],
    ...extra,
});

const rate = (key: string, count: number, of: number) => ({
    key,
    count,
    of,
    value: of ? count / of : null,
});
const figures = (replied: number) => ({
    audience: 1000,
    blocked: 0,
    cancelled: 0,
    pending: 0,
    retrying: 0,
    unknown: 0,
    sent: 1000,
    delivered: 1000,
    read: 600,
    replied,
    positive: 0,
    negative: 0,
    neutral: 0,
    opted_out: 0,
    tapped: 0,
    failed: 5,
    rates: [
        rate('delivery', 1000, 1000),
        rate('read', 600, 1000),
        rate('reply', replied, 1000),
        rate('failed', 5, 1000),
    ],
    failures: [{ class: 'undeliverable', code: '131026', count: 5 }],
    buttons: [],
    costs: [{ currency: 'TRY', amount: '120', per_reply: 1.2 }],
    unpriced: 0,
    read_minutes: 12,
    reply_minutes: 90,
    reply_hours: [{ hour: 0, count: replied }],
    untimed: 0,
});
const compared = (
    id: string,
    name: string,
    replied: number,
    reached = true,
) => ({
    id,
    name,
    status: 'completed',
    started_at: '2026-11-20T10:00:00Z',
    finished_at: '2026-11-20T10:30:00Z',
    duration_seconds: 1800,
    phone_number: '+90 212 555 01 23',
    phone_number_id: uuid(80),
    labels: [],
    audience: { kind: 'all', name: '' },
    window_reached: reached,
    figures: figures(replied),
    template: {
        name: id === 'c1' ? 'offer_price' : 'offer_plain',
        language: 'tr',
        category: 'MARKETING',
        header: 'none',
        body: 'Merhaba {{1}}',
        footer: '',
        buttons: [],
        missing: false,
        components: [{ type: 'BODY', text: 'Merhaba {{1}}' }],
        params: { body: ['Ayşe'] },
    },
});
const comparison = {
    kind: 'labels',
    window_hours: 72,
    timezone: 'UTC',
    generated_at: '2026-12-01T00:00:00Z',
    from: null,
    to: null,
    within: [],
    columns: [
        {
            id: PRICED,
            name: 'With price',
            color: 'blue',
            group: 'Price',
            campaign_ids: ['c1'],
            waiting_ids: ['c3'],
            figures: figures(150),
        },
        {
            id: UNPRICED,
            name: 'Without price',
            color: 'orange',
            group: 'Price',
            campaign_ids: ['c2'],
            waiting_ids: [],
            figures: figures(80),
        },
    ],
    campaigns: [
        compared('c1', 'Winter with price', 150),
        compared('c2', 'Winter without price', 80),
        compared('c3', 'Fresh one', 1, false),
    ],
    chances: [
        { metric: 'reply', verdict: 'likely', leader: PRICED, several: false },
        { metric: 'read', verdict: 'too_few', several: false },
    ],
    differences: [
        { kind: 'weekday', values: [['1'], ['5']] },
        // From a newer server: shown as it is, never a crash.
        { kind: 'moon', values: [['full'], []] },
    ],
    people: 1900,
    in_several: 100,
    shared_ids: [],
    left_out: 0,
};

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

type Call = { method: string; path: string; query: string; body: unknown };
let calls: Call[] = [];
let permissions: string[] = [];
/** A server from before labels: 404 and campaigns without the field. */
let old = false;
let exportStatus: string[] = [];

const sentTo = (method: string, path: string) =>
    calls.filter((c) => c.method === method && c.path === path);

function mockApi() {
    calls = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        const text = req.method === 'GET' ? '' : await req.clone().text();
        const path = url.pathname.replace('/api/v1', '');
        const body = text ? JSON.parse(text) : undefined;
        calls.push({
            method: req.method,
            path,
            query: decodeURIComponent(url.search),
            body,
        });
        const meta = { request_id: 'r' };
        const ok = (data: unknown, status = 200) =>
            json({ data, meta }, status);
        const row = (c: ReturnType<typeof campaign>) =>
            old ? { ...c, labels: undefined } : c;
        const all = [
            campaign('c1', 'Winter with price', {
                labels: labels.slice(0, 1).map(ref),
            }),
            campaign('c2', 'Winter without price', { status: 'cancelled' }),
            campaign('c4', 'Draft one', { status: 'draft', started_at: null }),
        ];
        if (path === '/me') return ok({ permissions, user: {} });
        if (path.startsWith('/campaign-labels') || path.includes('compare'))
            if (old) return json({ error: { code: 'NOT_FOUND' }, meta }, 404);
        if (path === '/campaign-labels') {
            if (req.method === 'GET') return ok(labels);
            const made = label(uuid(40), body.name, body.group ?? '', 0);
            labels = [...labels, made];
            return ok(made, 201);
        }
        if (path === '/campaign-labels/assign') return ok({ changed: 2 });
        const merge = /^\/campaign-labels\/([^/]+)\/merge$/.exec(path);
        if (merge) {
            labels = labels.filter((l) => l.id !== merge[1]);
            return ok(labels[0]);
        }
        const one = /^\/campaign-labels\/([^/]+)$/.exec(path);
        if (one && req.method === 'DELETE') {
            labels = labels.filter((l) => l.id !== one[1]);
            return new Response(null, { status: 204 });
        }
        if (one) {
            labels = labels.map((l) =>
                l.id === one[1] ? { ...l, ...body } : l,
            );
            return ok(labels.find((l) => l.id === one[1]));
        }
        if (path === '/campaigns/compare') return ok(comparison);
        if (path === '/campaigns/compare/exports') {
            const file = {
                id: 'e1',
                format: body?.format ?? 'pdf',
                created_at: '2026-12-01T00:00:00Z',
                filename: 'karşılaştırma 2026.pdf',
            };
            if (req.method === 'POST')
                return ok({ ...file, status: 'queued' }, 202);
            return ok([{ ...file, status: exportStatus.shift() ?? 'done' }]);
        }
        const set = /^\/campaigns\/(c\d)\/labels$/.exec(path);
        if (set)
            return ok(
                campaign(set[1]!, 'Winter with price', {
                    labels: labels
                        .filter((l) => body.label_ids.includes(l.id))
                        .map(ref),
                }),
            );
        if (/(forecast|health)$/.test(path))
            return json({ error: { code: 'NOT_FOUND' }, meta }, 404);
        if (/analytics$/.test(path))
            return ok({
                counts: {},
                metrics: [{ key: 'sent', source: 'meta', value: 90 }],
                rates: {},
                number_quality: 'GREEN',
                template_status: 'APPROVED',
                template_quality: 'GREEN',
                currency: 'USD',
                cost_estimate: '0',
                priced: 0,
                unpriced: 0,
                cost_breakdown: [],
                reconciled: [],
                timeline: [],
                classes: {},
                hourly: [],
                quick_replies: [],
                ai_cost: [],
            });
        const byId = /^\/campaigns\/(c\d)$/.exec(path);
        if (byId) return ok(row(all.find((c) => c.id === byId[1])!));
        if (path === '/campaigns')
            return req.method === 'POST'
                ? ok(row(campaign('c9', 'New')), 201)
                : ok(all.map(row));
        return ok([]);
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

const press = async (id: string) =>
    fireEvent.press(await screen.findByTestId(id));
/** Inside a platform sheet, whose host view the press events do not cross. */
const inSheet = async (id: string) => {
    const node = await screen.findByTestId(id);
    await act(async () => {
        const { onClick, onPress } = node.props;
        (onPress ?? onClick)({
            stopPropagation: () => {},
            nativeEvent: {},
        });
    });
};
const typeInSheet = async (id: string, text: string) => {
    const node = await screen.findByTestId(id);
    await act(async () => node.props.onChangeText(text));
};

beforeEach(async () => {
    mockWidth = 390;
    mockPush.mockClear();
    old = false;
    exportStatus = [];
    labels = [
        label(PRICED, 'With price', 'Price', 3),
        label(UNPRICED, 'Without price', 'Price', 2),
    ];
    permissions = ['campaigns.read', 'campaigns.create', 'templates.read'];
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

test('the list shows labels, and filters by them on the server', async () => {
    await render(wrap(<CampaignsScreen />));
    expect(await screen.findByText('With price')).toBeTruthy();
    expect(
        screen.getByTestId('campaign-row-c1').props.accessibilityLabel,
    ).toContain('Labels: With price');

    await press('campaigns-labels');
    await inSheet(`label-toggle-${PRICED}`);
    await inSheet(`label-toggle-${UNPRICED}`);
    await inSheet('label-match-all');
    await waitFor(() =>
        expect(sentTo('GET', '/campaigns').at(-1)!.query).toContain(
            `label_ids=${PRICED},${UNPRICED}`,
        ),
    );
    expect(sentTo('GET', '/campaigns').at(-1)!.query).toContain(
        'label_match=all',
    );

    await inSheet('label-match-none');
    await waitFor(() =>
        expect(sentTo('GET', '/campaigns').at(-1)!.query).toContain(
            'label_match=none',
        ),
    );
    expect(sentTo('GET', '/campaigns').at(-1)!.query).not.toContain(
        'label_ids',
    );
});

test('selected campaigns get a new label in seconds, whatever their status', async () => {
    await render(wrap(<CampaignsScreen />));
    await press('campaigns-select');
    await press('campaign-row-c1');
    await press('campaign-row-c2');
    expect(await screen.findByText('2 campaigns selected')).toBeTruthy();
    // Selecting does not open them.
    expect(mockPush).not.toHaveBeenCalled();

    await press('bulk-labels');
    await typeInSheet('label-search', '  Lifetime ');
    await inSheet('label-create');
    await waitFor(() =>
        expect(sentTo('POST', '/campaign-labels')[0]?.body).toMatchObject({
            name: 'Lifetime',
        }),
    );
    await waitFor(() =>
        expect(
            screen.getByTestId(`label-toggle-${uuid(40)}`).props
                .accessibilityState,
        ).toMatchObject({ checked: true }),
    );
    await inSheet('bulk-labels-apply');
    await waitFor(() =>
        expect(sentTo('POST', '/campaign-labels/assign')[0]?.body).toEqual({
            campaign_ids: ['c1', 'c2'],
            add: [uuid(40)],
        }),
    );
});

test('comparing needs campaigns that have started', async () => {
    await render(wrap(<CampaignsScreen />));
    await press('campaigns-select');
    await press('campaign-row-c1');
    await press('campaign-row-c4');
    await press('bulk-compare');
    expect(mockPush).not.toHaveBeenCalled();
    await press('campaign-row-c2');
    await press('bulk-compare');
    // Test ids are no UUIDs; the address carries both started campaigns.
    expect(mockPush).toHaveBeenCalledWith('/campaigns/compare?campaigns=c1,c2');
});

test('labels are renamed, merged and deleted with what it affects', async () => {
    await render(wrap(<CampaignsScreen />));
    await press('campaigns-labels');
    await inSheet('labels-manage');
    await inSheet(`label-${PRICED}`);
    await typeInSheet('label-name', 'without  PRICE');
    expect(
        screen.getByText('There is already a label called “Without price”.'),
    ).toBeTruthy();
    await typeInSheet('label-name', 'Price shown');
    await inSheet('label-color-green');
    await inSheet('label-save');
    await waitFor(() =>
        expect(sentTo('PATCH', `/campaign-labels/${PRICED}`)[0]?.body).toEqual({
            name: 'Price shown',
            color: 'green',
            group: 'Price',
        }),
    );

    await inSheet(`label-${UNPRICED}`);
    await inSheet('label-merge');
    await inSheet(`label-into-${PRICED}`);
    await inSheet('label-merge-confirm');
    await waitFor(() =>
        expect(
            sentTo('POST', `/campaign-labels/${UNPRICED}/merge`)[0]?.body,
        ).toEqual({ into_label_id: PRICED }),
    );

    await inSheet(`label-${PRICED}`);
    await inSheet('label-delete');
    expect(await screen.findByText(/Campaigns affected: 3\./)).toBeTruthy();
    await inSheet('label-delete-confirm');
    await waitFor(() =>
        expect(sentTo('DELETE', `/campaign-labels/${PRICED}`)).toHaveLength(1),
    );
});

test('a sent campaign is labelled on its page', async () => {
    await render(wrap(<CampaignDetail id="c1" />));
    await press('campaign-labels-edit');
    await inSheet(`label-toggle-${UNPRICED}`);
    await inSheet('campaign-labels-save');
    await waitFor(() =>
        expect(sentTo('PUT', '/campaigns/c1/labels')[0]?.body).toEqual({
            label_ids: [PRICED, UNPRICED],
        }),
    );
});

test('members who may only read see labels but cannot change them', async () => {
    permissions = ['campaigns.read'];
    await render(wrap(<CampaignDetail id="c1" />));
    expect(await screen.findByText('With price')).toBeTruthy();
    expect(screen.queryByTestId('campaign-labels-edit')).toBeNull();
});

test('the wizard offers labels in its first step', async () => {
    await render(
        wrap(<CampaignWizard onDone={jest.fn()} onCancel={jest.fn()} />),
    );
    await press('campaign-labels-edit');
    await inSheet(`label-toggle-${PRICED}`);
    await inSheet('wizard-labels-done');
    expect(await screen.findByText('With price')).toBeTruthy();
});

const chosen = {
    ...EMPTY_SELECTION,
    ids: [PRICED, UNPRICED],
};

test('a phone shows one figure at a time, with counts and chance', async () => {
    await render(wrap(<CompareScreen initial={chosen} />));
    expect(await screen.findByTestId('compare-row-replied')).toBeTruthy();
    expect(screen.queryByTestId('compare-row-read')).toBeNull();
    expect(screen.getByText('150 / 1,000')).toBeTruthy();
    expect(
        screen.getByText(/With price is very probably really higher/),
    ).toBeTruthy();
    await press('compare-metric-read');
    expect(screen.getByTestId('compare-row-read')).toBeTruthy();
    expect(screen.queryByTestId('compare-row-replied')).toBeNull();

    expect(screen.getByText('Not at the time yet: 1')).toBeTruthy();
    await press(`compare-open-${PRICED}`);
    await press('compare-behind-c3');
    expect(mockPush).toHaveBeenCalledWith('/campaigns/c3');
    expect(screen.getByText('Monday')).toBeTruthy();
    expect(screen.getByText('full')).toBeTruthy();
    expect(screen.getByText(/From more than one side: 100/)).toBeTruthy();

    await press('compare-window-24');
    await waitFor(() =>
        expect(sentTo('GET', '/campaigns/compare').at(-1)!.query).toContain(
            'window_hours=24',
        ),
    );
});

test('a tablet shows every figure in a table', async () => {
    mockWidth = 1180;
    await render(wrap(<CompareScreen initial={chosen} />));
    expect(await screen.findByTestId('compare-row-replied')).toBeTruthy();
    expect(screen.getByTestId('compare-row-read')).toBeTruthy();
    expect(screen.getByTestId('compare-row-cost')).toBeTruthy();
    expect(screen.queryByTestId('compare-metric-read')).toBeNull();
});

test('the curve tells its values to screen readers, hour by hour', async () => {
    await render(wrap(<CompareScreen initial={chosen} />));
    const chart = await screen.findByTestId('compare-curve');
    expect(chart.props.accessibilityValue.text).toBe(
        '6 h: With price 15%, Without price 8%',
    );
    for (let i = 0; i < 6; i++)
        await fireEvent(
            screen.getByTestId('compare-curve'),
            'accessibilityAction',
            { nativeEvent: { actionName: 'decrement' } },
        );
    expect(
        screen.getByTestId('compare-curve').props.accessibilityValue.text,
    ).toBe('0 h: With price 0%, Without price 0%');
});

test('the selection starts empty and is made in a sheet', async () => {
    await render(wrap(<CompareScreen initial={EMPTY_SELECTION} />));
    expect(await screen.findByTestId('compare-start')).toBeTruthy();
    expect(sentTo('GET', '/campaigns/compare')).toHaveLength(0);
    await fireEvent(
        screen.container.queryAll(
            (n) => n.props.label === 'What to compare?',
        )[0]!,
        'buttonPress',
    );
    await inSheet(`label-toggle-${PRICED}`);
    await inSheet(`label-toggle-${UNPRICED}`);
    await inSheet('compare-choose-done');
    expect(await screen.findByTestId('compare-figures')).toBeTruthy();
    expect(sentTo('GET', '/campaigns/compare')[0]!.query).toContain(
        `label_ids=${PRICED},${UNPRICED}`,
    );
});

const pick = async (id: string) =>
    act(async () => {
        const menu = await screen.findByTestId('compare-export');
        fireEvent(menu, 'pressAction', { nativeEvent: { event: id } });
    });

test('a file is made of what is on the screen and handed to the share sheet', async () => {
    exportStatus = ['running'];
    (File.downloadFileAsync as jest.Mock).mockResolvedValue({
        uri: 'file:///cache/x.pdf',
    });
    await render(wrap(<CompareScreen initial={chosen} />));
    await pick('pdf');
    await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalled(), {
        timeout: 6000,
    });
    expect(sentTo('POST', '/campaigns/compare/exports')[0]!.body).toMatchObject(
        {
            format: 'pdf',
            locale: 'en',
            label_ids: [PRICED, UNPRICED],
            window_hours: 72,
        },
    );
    const [url, , options] = (File.downloadFileAsync as jest.Mock).mock
        .calls[0];
    expect(url).toBe(
        'https://app.messora.tech/api/v1/campaigns/compare/exports/e1/download',
    );
    expect(options.headers).toEqual({ Authorization: 'Bearer tok' });
    expect((Sharing.shareAsync as jest.Mock).mock.calls[0][1]).toMatchObject({
        mimeType: 'application/pdf',
    });
}, 15_000);

test('a single analysis is exported the same way', async () => {
    await render(wrap(<AnalyticsScreen initialId="c1" />));
    expect(await screen.findByTestId('compare-export')).toBeTruthy();
});

describe('a server from before labels', () => {
    beforeEach(() => {
        old = true;
    });

    test('the list works as before, without labels or comparing', async () => {
        await render(wrap(<CampaignsScreen />));
        expect(await screen.findByText('Winter with price')).toBeTruthy();
        await waitFor(() =>
            expect(sentTo('GET', '/campaign-labels')).toHaveLength(1),
        );
        expect(screen.queryByTestId('campaigns-labels')).toBeNull();
        expect(screen.queryByTestId('campaigns-select')).toBeNull();
        expect(screen.queryByTestId('campaigns-compare')).toBeNull();
        expect(screen.getByTestId('campaigns-add')).toBeTruthy();
        expect(sentTo('GET', '/campaigns')[0]!.query).not.toContain('label');
    });

    test('a campaign opens without its labels section', async () => {
        await render(wrap(<CampaignDetail id="c1" />));
        expect((await screen.findAllByText(/winter_sale/)).length).toBeTruthy();
        expect(screen.queryByTestId('campaign-labels-edit')).toBeNull();
    });

    test('comparing says that the server is too old', async () => {
        await render(wrap(<CompareScreen initial={chosen} />));
        expect(await screen.findByTestId('compare-unavailable')).toBeTruthy();
    });
});

test('a link to a comparison opens it in the app', () => {
    const path = `/campaigns/compare?labels=${PRICED}%2C${UNPRICED}&window=24`;
    expect(routeForPath(path)).toEqual({ href: path, native: true });
    expect(routeForPath('/campaigns/compare')).toEqual({
        href: '/campaigns/compare',
        native: true,
    });
});
