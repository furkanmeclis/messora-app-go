import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react-native';
import { File } from 'expo-file-system';
import { Asset } from 'expo-media-library';
import type { ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import { ConversationView } from '@/features/inbox/conversation-view';
import { InboxScreen } from '@/features/inbox/inbox-screen';
import * as navModules from '@/navigation/modules';
import { I18nProvider } from '@/i18n/i18n';
import { outbox } from '@/outbox/outbox';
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
    // The native header's options: render the title and buttons inline.
    Stack: {
        Screen: ({
            options,
        }: {
            options?: {
                headerTitle?: string | (() => ReactNode);
                headerRight?: () => ReactNode;
                headerSearchBarOptions?: {
                    onChangeText: (e: {
                        nativeEvent: { text: string };
                    }) => void;
                };
            };
        }) => {
            const { TextInput, View } = jest.requireActual('react-native');
            const bar = options?.headerSearchBarOptions;
            return (
                <View>
                    {typeof options?.headerTitle === 'function'
                        ? options.headerTitle()
                        : null}
                    {options?.headerRight?.()}
                    {bar ? (
                        <TextInput
                            testID="search-input"
                            onChangeText={(text: string) =>
                                bar.onChangeText({ nativeEvent: { text } })
                            }
                        />
                    ) : null}
                </View>
            );
        },
    },
}));
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
    const { forwardRef } = jest.requireActual('react');
    const { View } = jest.requireActual('react-native');
    return {
        __esModule: true,
        default: forwardRef(
            ({ children }: { children: ReactNode }, _ref: unknown) => (
                <View>{children}</View>
            ),
        ),
    };
});
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-sharing', () => ({}));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('expo-audio', () => ({
    useAudioPlayer: () => ({ play: jest.fn(), pause: jest.fn() }),
    useAudioPlayerStatus: () => ({
        playing: false,
        duration: 3,
        currentTime: 0,
    }),
    useAudioRecorder: () => ({
        prepareToRecordAsync: jest.fn(),
        record: jest.fn(),
        stop: jest.fn(),
        currentTime: 0,
        uri: null,
    }),
    useAudioRecorderState: () => ({ isRecording: false, durationMillis: 0 }),
    RecordingPresets: { HIGH_QUALITY: {} },
    setAudioModeAsync: jest.fn(async () => undefined),
    requestRecordingPermissionsAsync: jest.fn(async () => ({
        granted: true,
        canAskAgain: true,
    })),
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
const CID = '019a8c2e-4f1b-7a0e-9c3d-5e7a1000000e';
const meta = { request_id: 'r' };

/** null: a server from before the numbers. */
let tabCounts: object | null = null;
let oraItems: object[] | null = null;

const conversation = (windowOpen: boolean) => ({
    id: CID,
    contact: {
        id: 'k1',
        name: 'Ayşe Yılmaz',
        phone: '+905321234567',
        profile_name: 'Ayşe',
        opted_out: false,
        ai_disabled: false,
    },
    phone_number: {
        id: 'p1',
        account_id: 'acc1',
        display_phone_number: '+90 212 555 01 23',
        verified_name: 'Messora Demo',
    },
    status: 'open',
    assignee: null,
    unread_count: 2,
    last_message_at: new Date().toISOString(),
    last_inbound_at: new Date().toISOString(),
    window_open: windowOpen,
    window_expires_at: windowOpen
        ? new Date(Date.now() + 5 * 3600_000).toISOString()
        : null,
    last_message: {
        body: 'Siparişim ne zaman gelir?',
        direction: 'inbound',
        status: 'received',
        type: 'text',
    },
    closed_at: null,
    created_at: '2026-11-20T12:00:00Z',
    owner_type: 'human',
    ai_mode: 'off',
    ai_status: 'idle',
    ai_status_detail: null,
    ai_profile_id: null,
    pending_handoff_id: null,
});

const message = (id: string, body: string, extra = {}) => ({
    id,
    direction: 'inbound',
    type: 'text',
    body,
    status: 'received',
    wamid: null,
    reply_to_wamid: null,
    source: 'webhook',
    sent_by: null,
    ai_usage_id: null,
    error_code: null,
    error_title: null,
    media: null,
    template: null,
    occurred_at: new Date().toISOString(),
    sent_at: null,
    delivered_at: null,
    read_at: null,
    failed_at: null,
    created_at: new Date().toISOString(),
    ...extra,
});

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

let windowOpen = true;
let extraMessages: object[] = [];
let templates: object[] = [];
let offers: object[] = [];
let quickReplies: object[] = [];
let assetStatus = 200;
let engine = 'meilisearch';
let requests: Request[] = [];
let ops: object | null = null;
let recognised: boolean | undefined;
/** The plan's features of /me; none: no plan information. */
let features: string[] | undefined;
let unreadNotifications = 0;

function mockApi() {
    requests = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        requests.push(req);
        const url = new URL(req.url);
        const p = url.pathname.replace('/api/v1', '');
        if (p === '/me')
            return json({
                data: {
                    permissions: [
                        'conversations.read_all',
                        'conversations.reply',
                        'conversations.assign',
                        'quick_replies.read',
                        'quick_replies.manage',
                    ],
                    user: { id: 'u1', name: 'Mehmet' },
                    ...(features ? { tenant: { plan: { features } } } : {}),
                },
                meta,
            });
        if (p === '/notifications')
            return json({
                data: {
                    items: [],
                    has_more: false,
                    unread_count: unreadNotifications,
                },
                meta,
            });
        if (p === '/ops/overview' && ops) return json({ data: ops, meta });
        if (p === '/templates') return json({ data: templates, meta });
        if (p === '/quick-replies') return json({ data: quickReplies, meta });
        if (p === '/library/assets/as1')
            return assetStatus === 200
                ? json({
                      data: { id: 'as1', kind: 'document', name: 'Fiyat.pdf' },
                      meta,
                  })
                : json(
                      { error: { code: 'NOT_FOUND', message: 'x' }, meta },
                      assetStatus,
                  );
        if (p === '/offers') return json({ data: offers, meta });
        if (p === '/search')
            return json({
                data: {
                    engine,
                    took_ms: 1,
                    quick_actions: [],
                    groups:
                        engine === 'database'
                            ? []
                            : [
                                  {
                                      type: 'messages',
                                      total: 1,
                                      hits: [
                                          {
                                              type: 'messages',
                                              id: 'h1',
                                              title: 'Ayşe Yılmaz',
                                              subtitle: 'Kargo ne zaman?',
                                              url: `/inbox/${CID}`,
                                              conversation_id: CID,
                                              contrunid: null,
                                              highlights: {
                                                  title: [],
                                                  subtitle: [],
                                              },
                                          },
                                      ],
                                  },
                              ],
                },
                meta,
            });
        if (p === '/conversations/counts')
            return tabCounts
                ? json({ data: tabCounts, meta })
                : json(
                      { error: { code: 'NOT_FOUND', message: '' }, meta },
                      404,
                  );
        if (p === '/assistant/start' && oraItems)
            return json({ data: { items: oraItems }, meta });
        if (p === '/conversations/unread-count')
            return json({
                data: { unread: 1, waiting_human: 3, department_ids: [] },
                meta,
            });
        if (p === '/conversations')
            return json({ data: [conversation(windowOpen)], meta });
        if (p === `/conversations/${CID}`)
            return json({
                data: {
                    ...conversation(windowOpen),
                    auto_reply_recognition: recognised,
                },
                meta,
            });
        if (p === `/conversations/${CID}/read`)
            return json({
                data: { ...conversation(windowOpen), unread_count: 0 },
                meta,
            });
        if (p === `/conversations/${CID}/messages`)
            return json({
                data: [
                    ...extraMessages,
                    message('m2', 'Siparişim ne zaman gelir?', {
                        wamid: 'wamid.m2',
                    }),
                    message('m1', 'Merhaba', {
                        direction: 'outbound',
                        status: 'read',
                        type: 'template',
                        body: '',
                        template: {
                            name: 'welcome',
                            language: 'tr',
                            source: 'sent',
                            version: 1,
                            body: {
                                raw_text: 'Hoş geldin {{1}}',
                                text: 'Hoş geldin Ayşe',
                                params: { '1': 'Ayşe' },
                            },
                            buttons: [
                                { type: 'quick_reply', text: 'Teşekkürler' },
                            ],
                        },
                    }),
                ],
                meta,
            });
        return json({ data: [], meta });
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
        <GestureHandlerRootView>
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
        </GestureHandlerRootView>
    );
}

beforeEach(async () => {
    mockPush.mockClear();
    windowOpen = true;
    extraMessages = [];
    templates = [];
    offers = [];
    engine = 'meilisearch';
    ops = null;
    features = undefined;
    unreadNotifications = 0;
    outbox.update(() => []);
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mockApi();
});
afterEach(() => jest.restoreAllMocks());

test('lists conversations with unread badges and opens one on phones', async () => {
    mockWidth = 390;
    await render(wrap(<InboxScreen />));
    expect(await screen.findByText('Ayşe Yılmaz')).toBeTruthy();
    expect(screen.getByText(/^Siparişim ne zaman gelir\?/)).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    // read_all shows the "All" filter.
    expect(await screen.findByTestId('inbox-chip-all')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('conversation-row'));
    expect(mockPush).toHaveBeenCalledWith(`/inbox/${CID}`);
    expect(
        requests.every((r) => r.headers.get('Authorization') === 'Bearer tok'),
    ).toBe(true);
});

test('the bell stands in the inbox where Ora has the tab', async () => {
    features = ['ai_assistant'];
    unreadNotifications = 3;
    await render(wrap(<InboxScreen />));
    const bell = await screen.findByTestId('inbox-notifications');
    await waitFor(() =>
        expect(bell.props.accessibilityLabel).toBe('Notifications, 3 unread'),
    );
    expect(screen.getByTestId('inbox-notifications-badge')).toHaveTextContent(
        '3',
    );
    await fireEvent.press(bell);
    expect(mockPush).toHaveBeenCalledWith('/notifications');
});

test('without Ora the notifications keep their tab and there is no bell', async () => {
    features = [];
    unreadNotifications = 3;
    await render(wrap(<InboxScreen />));
    await screen.findByTestId('conversation-row');
    expect(screen.queryByTestId('inbox-notifications')).toBeNull();
});

test('the waiting strip counts what waits and opens the overview', async () => {
    mockWidth = 390;
    // A person awaited, nobody assigned, failed jobs: three things.
    ops = {
        generated_at: '2026-11-29T12:00:00Z',
        conversations: {
            awaiting_human: [
                {
                    conversation_id: CID,
                    contrunid: 'k1',
                    contrunname: 'Ayşe Yılmaz',
                    phone_e164: '+905321234567',
                    escalated_at: '2026-11-29T11:30:00Z',
                    reason: 'customer_request',
                },
            ],
            awaiting_human_total: 1,
            unassigned: [
                {
                    conversation_id: 'c2',
                    contrunid: 'k2',
                    contrunname: 'Can',
                    phone_e164: '+905320000000',
                    waiting_since: '2026-11-29T11:00:00Z',
                    unread_count: 1,
                    owner_type: 'none',
                    assignee_id: null,
                    assignee_name: null,
                },
            ],
            unassigned_total: 2,
            waiting_reply: [],
            waiting_reply_total: 0,
            ai_active: 0,
            recent_inbound: [],
            recent_outbound: [],
        },
        alerts: { failed_jobs: 1, accounts: [], numbers: [], events: [] },
    };
    await render(wrap(<InboxScreen />));
    const strip = await screen.findByTestId('waiting-strip');
    expect(screen.getByText('3 things are waiting for you')).toBeTruthy();
    await fireEvent.press(strip);
    expect(mockPush).toHaveBeenCalledWith('/(app)/(tabs)/(more)/overview');
});

test('the waiting strip stays hidden when nothing waits', async () => {
    mockWidth = 390;
    ops = { generated_at: '2026-11-29T12:00:00Z' };
    await render(wrap(<InboxScreen />));
    expect(await screen.findByText('Ayşe Yılmaz')).toBeTruthy();
    await waitFor(() =>
        expect(requests.some((r) => r.url.includes('/ops/overview'))).toBe(
            true,
        ),
    );
    expect(screen.queryByTestId('waiting-strip')).toBeNull();
});

test('who waits for a person: a chip with the number, asked from the server', async () => {
    mockWidth = 390;
    await render(wrap(<InboxScreen />));
    const chip = await screen.findByTestId('inbox-chip-waitingHuman');
    await waitFor(() =>
        expect(chip.props.accessibilityLabel).toBe('Waiting for a person, 3'),
    );
    await fireEvent.press(chip);
    await waitFor(() =>
        expect(
            requests.some(
                (r) =>
                    new URL(r.url).pathname.endsWith('/conversations') &&
                    new URL(r.url).searchParams.get('ai') === 'waiting_human' &&
                    new URL(r.url).searchParams.get('status') === 'open',
            ),
        ).toBe(true),
    );
});

test('the chips say how many; what the server leaves out has no number', async () => {
    mockWidth = 390;
    tabCounts = { all: 100, mine: 6 };
    await render(wrap(<InboxScreen />));
    const label = (chip: string) =>
        screen.getByTestId(`inbox-chip-${chip}`).props.accessibilityLabel;
    await screen.findByTestId('inbox-chip-all');
    await waitFor(() => expect(label('all')).toMatch(/, 99\+$/));
    expect(label('mine')).toMatch(/, 6$/);
    expect(label('unassigned')).not.toMatch(/\d/);
    tabCounts = null;
});

test('an older server sends no numbers and the chips show none', async () => {
    mockWidth = 390;
    await render(wrap(<InboxScreen />));
    await screen.findByText('Ayşe Yılmaz');
    await waitFor(() =>
        expect(requests.some((r) => r.url.includes('/counts'))).toBe(true),
    );
    expect(
        screen.getByTestId('inbox-chip-all').props.accessibilityLabel,
    ).not.toMatch(/\d/);
});

test('changes of Ora that wait for an approval stand above the list', async () => {
    mockWidth = 390;
    features = ['ai_assistant'];
    oraItems = [
        { kind: 'approval', count: 2, link: '' },
        { kind: 'question', count: 1, link: '' },
    ];
    await render(wrap(<InboxScreen />));
    const pill = await screen.findByTestId('ora-approvals');
    expect(pill.props.accessibilityLabel).toBe('Ora, 2 approvals');
    await fireEvent.press(pill);
    expect(mockPush).toHaveBeenCalledWith('/assistant');
    oraItems = null;
});

test('the waiting strip stays out when the overview is closed to the member', async () => {
    mockWidth = 390;
    ops = {
        generated_at: '2026-11-29T12:00:00Z',
        alerts: { failed_jobs: 2, accounts: [], numbers: [], events: [] },
    };
    const actual = navModules.moduleAccess;
    jest.spyOn(navModules, 'moduleAccess').mockImplementation((m, me) =>
        m.key === 'overview' ? { visible: false, locked: null } : actual(m, me),
    );
    await render(wrap(<InboxScreen />));
    expect(await screen.findByText('Ayşe Yılmaz')).toBeTruthy();
    expect(screen.queryByTestId('waiting-strip')).toBeNull();
    // The overview is not even asked for.
    expect(requests.some((r) => r.url.includes('/ops/overview'))).toBe(false);
});

test('tablets show the list and the conversation side by side', async () => {
    mockWidth = 1194;
    await render(wrap(<InboxScreen initialId={CID} />));
    expect(await screen.findByTestId('split-detail')).toBeTruthy();
    expect(await screen.findByTestId('thread')).toBeTruthy();
});

test('a conversation renders templates, marks read and queues replies', async () => {
    mockWidth = 390;
    await render(wrap(<ConversationView id={CID} native />));
    expect(await screen.findByText('Hoş geldin Ayşe')).toBeTruthy();
    expect(screen.getByText('Teşekkürler')).toBeTruthy();
    expect(screen.getByTestId('template-message')).toBeTruthy();
    await waitFor(() =>
        expect(
            requests.some((r) => r.url.endsWith(`/conversations/${CID}/read`)),
        ).toBe(true),
    );
    await fireEvent.changeText(
        screen.getByTestId('composer-input'),
        'Yarın gelir',
    );
    await fireEvent.press(screen.getByTestId('composer-send'));
    expect(outbox.snapshot).toHaveLength(1);
    expect(outbox.snapshot[0]).toMatchObject({
        conversationId: CID,
        workspaceId: WS,
        payload: { type: 'text', body: 'Yarın gelir' },
        state: 'queued',
    });
    expect(await screen.findByTestId('outbox-bubble')).toBeTruthy();
});

test('a closed window offers a template instead of free text', async () => {
    mockWidth = 390;
    windowOpen = false;
    await render(wrap(<ConversationView id={CID} native />));
    expect(await screen.findByTestId('window-closed')).toBeTruthy();
    expect(screen.queryByTestId('composer-input')).toBeNull();
    expect(screen.getByTestId('composer-template')).toBeTruthy();
    // Internal notes stay possible.
    await fireEvent.press(screen.getByTestId('window-note'));
    expect(await screen.findByTestId('composer-input')).toBeTruthy();
});

const template = (id: string, name: string, text: string) => ({
    id,
    name,
    language: 'en',
    category: 'UTILITY',
    status: 'APPROVED',
    components: [{ type: 'BODY', text }],
});

test('a template is filled in value by value from the closed window', async () => {
    mockWidth = 390;
    windowOpen = false;
    templates = [
        template('t1', 'order_ready', 'Hi {{1}}, order {{2}} is ready.'),
        template('t2', 'thanks', 'Thank you.'),
    ];
    await render(wrap(<ConversationView id={CID} native />));
    await fireEvent.press(await screen.findByTestId('composer-template'));
    expect(await screen.findByText('Templates')).toBeTruthy();
    const options = await screen.findAllByTestId('template-option');
    expect(options).toHaveLength(2);
    expect(options[0]).toHaveTextContent(/Hi \{\{1\}\}.*2 values/);
    await fireEvent.press(options[0]!);

    // The name is known: it starts at the order, with the preview filled.
    expect(await screen.findByTestId('template-step')).toHaveTextContent(
        'Value 2 of 2',
    );
    expect(screen.getByTestId('template-preview')).toHaveTextContent(
        /Hi Ayşe, order \{\{2\}\} is ready\./,
    );
    // Sending without it says so, at the field.
    await fireEvent.press(screen.getByTestId('template-send'));
    expect(await screen.findByTestId('template-var-2-error')).toBeTruthy();
    expect(outbox.snapshot).toHaveLength(0);

    await fireEvent.changeText(screen.getByTestId('template-var-2'), 'A-17');
    expect(screen.getByTestId('template-preview')).toHaveTextContent(
        /order A-17 is ready/,
    );
    // Back to the first value: another of the customer's fields.
    await fireEvent.press(screen.getByTestId('template-previous'));
    await fireEvent.press(await screen.findByTestId('template-field-name'));
    await fireEvent.press(screen.getByTestId('template-next'));
    await fireEvent.press(await screen.findByTestId('template-send'));
    expect(outbox.snapshot[0]).toMatchObject({
        conversationId: CID,
        payload: {
            type: 'template',
            name: 'order_ready',
            params: { body: ['Ayşe Yılmaz', 'A-17'] },
            preview: 'Hi Ayşe Yılmaz, order A-17 is ready.',
        },
    });
    await waitFor(() =>
        expect(screen.queryByTestId('attach-panel')).toBeNull(),
    );
});

test('a one-time code is asked for, a catalogue template is refused', async () => {
    mockWidth = 390;
    windowOpen = false;
    templates = [
        {
            ...template('t1', 'login_code', '{{1}} is your code.'),
            category: 'AUTHENTICATION',
            components: [
                { type: 'BODY', text: '{{1}} is your code.' },
                {
                    type: 'BUTTONS',
                    buttons: [
                        {
                            type: 'URL',
                            text: 'Copy',
                            url: 'https://x.example/otp{{1}}',
                        },
                    ],
                },
            ],
        },
        {
            ...template('t2', 'catalogue', 'Our products'),
            components: [
                { type: 'BODY', text: 'Our products' },
                {
                    type: 'BUTTONS',
                    buttons: [{ type: 'CATALOG', text: 'View' }],
                },
            ],
        },
    ];
    await render(wrap(<ConversationView id={CID} native />));
    await fireEvent.press(await screen.findByTestId('composer-template'));
    // By name: this server gives no dates.
    await fireEvent.press(
        (await screen.findAllByTestId('template-option'))[0]!,
    );
    expect(await screen.findByTestId('template-refused')).toHaveTextContent(
        /cannot be sent.*catalogue/,
    );
    await fireEvent.press(screen.getByTestId('template-send'));
    expect(outbox.snapshot).toHaveLength(0);

    await fireEvent.press(screen.getByTestId('panel-back'));
    await fireEvent.press(
        (await screen.findAllByTestId('template-option'))[1]!,
    );
    await fireEvent.press(await screen.findByTestId('template-send'));
    expect(await screen.findByTestId('template-otp-error')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('template-otp'), '123456');
    await fireEvent.press(screen.getByTestId('template-send'));
    expect(outbox.snapshot[0]).toMatchObject({
        payload: {
            type: 'template',
            name: 'login_code',
            params: { otp_code: '123456' },
            preview: '123456 is your code.',
        },
    });
});

describe('a quick reply with a file', () => {
    beforeEach(() => {
        mockWidth = 390;
        quickReplies = [
            {
                id: 'q1',
                shortcut: 'fiyat',
                title: 'fiyat',
                body: 'Merhaba {{contact.name}}, liste ekte.',
                media_asset_id: 'as1',
                created_by: null,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            },
        ];
    });
    afterEach(() => {
        quickReplies = [];
        assetStatus = 200;
    });
    const choose = async () => {
        await render(wrap(<ConversationView id={CID} native />));
        await fireEvent.changeText(
            await screen.findByTestId('composer-input'),
            '/fi',
        );
        await fireEvent.press(
            await screen.findByLabelText(/^\/fiyat: Merhaba/),
        );
    };

    test('sends the file with the text', async () => {
        await choose();
        await waitFor(() =>
            expect(screen.getByTestId('composer-file')).toHaveTextContent(
                'Fiyat.pdf',
            ),
        );
        await fireEvent.press(screen.getByTestId('composer-send'));
        expect(outbox.snapshot).toHaveLength(1);
        expect(outbox.snapshot[0]).toMatchObject({
            payload: {
                type: 'raw',
                body: {
                    type: 'document',
                    media: {
                        asset_id: 'as1',
                        filename: 'Fiyat.pdf',
                        caption: expect.stringMatching(/^Merhaba .*liste ekte/),
                    },
                },
            },
        });
        expect(screen.queryByTestId('composer-file')).toBeNull();
    });

    test('says that only the text goes when the file is gone', async () => {
        assetStatus = 404;
        await choose();
        await waitFor(() =>
            expect(screen.getByTestId('composer-file')).toHaveTextContent(
                /could not be added/,
            ),
        );
        await fireEvent.press(screen.getByTestId('composer-send'));
        expect(outbox.snapshot[0]).toMatchObject({ payload: { type: 'text' } });
    });
});

test('"+" opens the panel in the keyboard’s place', async () => {
    mockWidth = 390;
    offers = [
        {
            id: 'o1',
            title: 'Winter sale',
            description: '',
            discount_text: '25% off',
            product: '',
            image_url: null,
            image_asset_id: 'a1',
            cta_url: null,
            coupon_code: 'WINTER',
            template_id: null,
            status: 'active',
        },
    ];
    await render(wrap(<ConversationView id={CID} native />));
    const plus = await screen.findByTestId('composer-attach');
    expect(plus.props.accessibilityLabel).toBe('Attach');
    await fireEvent.press(plus);
    expect(await screen.findByTestId('attach-grid')).toBeTruthy();
    expect(screen.getByTestId('composer-attach').props.accessibilityLabel).toBe(
        'Show the keyboard',
    );
    // The role may not read the media library.
    expect(screen.queryByTestId('attach-library')).toBeNull();
    expect(screen.getByTestId('attach-photos')).toBeTruthy();
    expect(screen.getByTestId('attach-handoff')).toBeTruthy();

    // A page inside the panel, and back to the icons.
    await fireEvent.press(screen.getByTestId('attach-quick'));
    expect(await screen.findByTestId('quick-add')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('panel-back'));
    expect(await screen.findByTestId('attach-grid')).toBeTruthy();

    // An offer shows as the customer gets it before it is sent.
    await fireEvent.press(screen.getByTestId('attach-offers'));
    await fireEvent.press(await screen.findByTestId('offer-o1'));
    expect(await screen.findByTestId('offer-preview')).toHaveTextContent(
        /Winter sale.*25% off.*WINTER/s,
    );
    expect(outbox.snapshot).toHaveLength(0);
    await fireEvent.press(screen.getByTestId('offer-send'));
    expect(outbox.snapshot[0]).toMatchObject({
        payload: {
            type: 'raw',
            body: { type: 'image', media: { asset_id: 'a1' } },
        },
    });
    await waitFor(() =>
        expect(screen.queryByTestId('attach-panel')).toBeNull(),
    );
});

test('a long message opens with "read more", a link shows its page', async () => {
    mockWidth = 390;
    extraMessages = [
        message('m5', `https://files.example.com/${'x'.repeat(1500)}`),
        message('m4', 'Buna bakar mısınız https://shop.example.com/canta', {
            link_preview: {
                url: 'https://shop.example.com/canta',
                title: 'Deri çanta',
                description: 'El yapımı',
                site_name: 'Shop',
                image: { id: 'p1', width: 800, height: 420 },
            },
        }),
        // The file never arrived; its caption still shows.
        message('m3', 'Fatura burada', {
            type: 'image',
            media: {
                id: 'f1',
                filename: '',
                mime_type: 'image/jpeg',
                size_bytes: 0,
                status: 'failed',
            },
        }),
    ];
    await render(wrap(<ConversationView id={CID} native />));
    expect(await screen.findByTestId('link-card')).toHaveTextContent(
        /Deri çanta.*El yapımı.*shop\.example\.com/s,
    );
    expect(screen.getByTestId('missing-media')).toBeTruthy();
    expect(screen.getByText(/^Fatura burada/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('read-more'));
    expect(screen.queryByTestId('read-more')).toBeNull();
});

test('search in the inbox finds conversations and messages in place', async () => {
    mockWidth = 390;
    await render(wrap(<InboxScreen />));
    expect(await screen.findByTestId('conversation-row')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('search-input'), 'kargo');
    expect(await screen.findByTestId('search-hit-messages')).toBeTruthy();
    const url = new URL(requests.find((r) => r.url.includes('/search?'))!.url);
    expect(url.searchParams.get('types')).toBe('conversations,messages');
    await fireEvent.press(screen.getByTestId('search-hit-messages'));
    expect(mockPush).toHaveBeenCalledWith(`/inbox/${CID}`, {
        withAnchor: true,
    });

    // The engine is down: the list itself, by name and number.
    engine = 'database';
    await fireEvent.changeText(screen.getByTestId('search-input'), 'ayşe');
    expect(await screen.findByTestId('conversation-row')).toBeTruthy();
    await waitFor(() =>
        expect(
            requests.some(
                (r) =>
                    new URL(r.url).pathname.endsWith('/conversations') &&
                    new URL(r.url).searchParams.get('q') === 'ayşe',
            ),
        ).toBe(true),
    );
});

/** Opens a message's long-press menu, as a screen reader does. */
const holdMessage = (text: RegExp) =>
    fireEvent(
        screen
            .getAllByTestId('message-bubble')
            .find((b) => text.test(String(b.props.accessibilityLabel)))!,
        'accessibilityAction',
        { nativeEvent: { actionName: 'menu' } },
    );

test('the message menu replies with a quote and shows message info', async () => {
    mockWidth = 390;
    await render(wrap(<ConversationView id={CID} native />));
    expect(await screen.findByText(/^Siparişim ne zaman gelir\?/)).toBeTruthy();
    // The header: name and the window countdown.
    expect(screen.getByTestId('chat-title')).toBeTruthy();
    expect(screen.getByTestId('window-state')).toHaveTextContent(
        /left to reply/,
    );

    await holdMessage(/Siparişim/);
    expect(await screen.findByTestId('hold-menu')).toBeTruthy();
    // Reactions need messages.send; WhatsApp has no delete or edit.
    expect(screen.queryByTestId('reaction-bar')).toBeNull();
    expect(
        screen.queryAllByTestId(/^hold-(reply|copy|save|info|delete)$/),
    ).toHaveLength(3);
    await fireEvent.press(screen.getByTestId('hold-reply'));
    expect(await screen.findByTestId('reply-bar')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('composer-input'), 'Yarın');
    await fireEvent.press(screen.getByTestId('composer-send'));
    expect(outbox.snapshot[0]).toMatchObject({
        payload: { type: 'text', body: 'Yarın', replyTo: 'wamid.m2' },
    });
    expect(screen.queryByTestId('reply-bar')).toBeNull();

    await waitFor(() => expect(screen.queryByTestId('hold-menu')).toBeNull());
    await holdMessage(/Siparişim/);
    await fireEvent.press(await screen.findByTestId('hold-info'));
    // The info sheet opens after the send's re-render settles; CI is slower.
    expect(
        await screen.findByText('Received', undefined, { timeout: 5000 }),
    ).toBeTruthy();
});

test('messages from the phone are marked, edited and deleted ones say so', async () => {
    mockWidth = 390;
    const at = new Date().toISOString();
    const sent = { direction: 'outbound', status: 'sent', sent_by: 'phone' };
    extraMessages = [
        message('p4', '', {
            type: 'media_placeholder',
            placeholder: 'view_in_app',
        }),
        message('p3', '', {
            ...sent,
            source: 'phone',
            type: 'revoked',
            wamid: 'wamid.p3',
            revoked_at: at,
        }),
        message('p2', 'Kargoda', { ...sent, source: 'phone', edited_at: at }),
        message('p1', 'Eski sohbet', { source: 'history' }),
    ];
    await render(wrap(<ConversationView id={CID} native />));
    expect(await screen.findByText(/^Kargoda/)).toBeTruthy();
    // Not the deleted one, nor the imported one, which has the line.
    expect(screen.getAllByTestId('from-phone')).toHaveLength(1);
    expect(screen.getAllByText('Sent from the phone')).toHaveLength(1);
    expect(screen.getAllByTestId('import-end')).toHaveLength(1);
    expect(screen.getByText(/^edited · /)).toBeTruthy();
    expect(screen.getByText(/^This message was deleted/)).toBeTruthy();
    expect(
        screen.getByText(/^Open this message in WhatsApp on the phone/),
    ).toBeTruthy();
    const bubble = (text: RegExp) =>
        screen
            .getAllByTestId('message-bubble')
            .find((b) => text.test(String(b.props.accessibilityLabel)))!;
    expect(bubble(/Kargoda/).props.accessibilityLabel).toMatch(
        /Sent from the phone, Kargoda, edited/,
    );
    expect(
        bubble(/This message was deleted/).props.accessibilityLabel,
    ).not.toMatch(/phone/);
    // Nothing to reply to, copy or react to in a deleted message.
    expect(
        bubble(/This message was deleted/).props.accessibilityActions.map(
            (a: { name: string }) => a.name,
        ),
    ).toEqual(['menu', 'info']);
});

test('an automatic reply is labelled, explained and corrected', async () => {
    extraMessages = [
        message('m3', 'Mesajınız için teşekkürler.', {
            wamid: 'wamid.m3',
            auto_reply: {
                automatic: true,
                pending: false,
                decided_by: 'signals',
                signals: ['timing', 'phrase'],
                phrase: 'mesajınız için teşekkür',
                delay_seconds: 2,
            },
        }),
    ];
    recognised = true;
    try {
        await render(wrap(<ConversationView id={CID} native />));
        await waitFor(() =>
            expect(screen.getByTestId('auto-reply-label')).toBeTruthy(),
        );
        // Only the marked one carries the label.
        expect(screen.getAllByTestId('auto-reply-label')).toHaveLength(1);
        await fireEvent.press(screen.getByTestId('auto-reply-label'));
        await waitFor(() =>
            expect(screen.getByTestId('message-info')).toBeTruthy(),
        );
        expect(
            screen.getByText('It came 2 s after your message was delivered'),
        ).toBeTruthy();
        expect(
            screen.getByText('It contains “mesajınız için teşekkür”'),
        ).toBeTruthy();
        expect(await screen.findByTestId('auto-reply-real')).toBeTruthy();
        const labelled = screen
            .getAllByTestId('message-bubble')
            .find((b) =>
                String(b.props.accessibilityLabel).includes('Automatic reply'),
            )!;
        const run = (el: typeof labelled, actionName: string) =>
            fireEvent(el, 'accessibilityAction', {
                nativeEvent: { actionName },
            });
        await run(labelled, 'auto-reply');
        await waitFor(() =>
            expect(
                requests.some(
                    (r) =>
                        r.method === 'PUT' &&
                        r.url.endsWith('/messages/m3/auto-reply'),
                ),
            ).toBe(true),
        );
    } finally {
        extraMessages = [];
        recognised = undefined;
    }
});

test('without the recognition nothing can be marked', async () => {
    await render(wrap(<ConversationView id={CID} native />));
    await waitFor(() =>
        expect(screen.getAllByTestId('message-bubble').length).toBe(2),
    );
    for (const b of screen.getAllByTestId('message-bubble'))
        expect(
            b.props.accessibilityActions.map((a: { name: string }) => a.name),
        ).not.toContain('auto-reply');
});

test('a photo is saved from its menu and from the full-screen view', async () => {
    mockWidth = 390;
    extraMessages = [
        message('m3', '', {
            type: 'image',
            media: {
                id: 'f1',
                filename: '',
                mime_type: 'image/jpeg',
                size_bytes: 1000,
                status: 'stored',
            },
        }),
    ];
    jest.mocked(File.downloadFileAsync).mockImplementation(
        async (_url, dest) => dest as File,
    );
    await render(wrap(<ConversationView id={CID} native />));
    expect(await screen.findByText(/^Siparişim ne zaman gelir\?/)).toBeTruthy();
    // Only the photo can be saved.
    const savable = screen
        .getAllByTestId('message-bubble')
        .filter((b) =>
            b.props.accessibilityActions.some(
                (a: { name: string }) => a.name === 'save',
            ),
        );
    expect(savable).toHaveLength(1);
    await holdMessage(/Photo/);
    await fireEvent.press(await screen.findByTestId('hold-save'));
    await waitFor(() => expect(screen.queryByTestId('hold-menu')).toBeNull());
    expect(await screen.findByText('Photo saved to the gallery')).toBeTruthy();

    // Full screen, the result shows in the viewer itself.
    jest.mocked(Asset.create).mockRejectedValueOnce(new Error('full'));
    await fireEvent.press(await screen.findByRole('button', { name: 'Photo' }));
    await fireEvent.press(await screen.findByTestId('media-save'));
    expect(await screen.findByTestId('media-save-result')).toHaveTextContent(
        /could not be saved/,
    );
});

test('an empty composer offers a voice message', async () => {
    mockWidth = 390;
    await render(wrap(<ConversationView id={CID} native />));
    expect(await screen.findByTestId('composer-voice')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('composer-input'), 'Merhaba');
    expect(screen.queryByTestId('composer-voice')).toBeNull();
    expect(screen.getByTestId('composer-send')).toBeTruthy();
});

test('reactions sit on the bubble, open who reacted and send from the menu', async () => {
    mockWidth = 390;
    let stored = [
        {
            emoji: '❤️',
            direction: 'outbound',
            by: { type: 'member', member_id: 'u1', name: 'Mehmet' },
            at: new Date().toISOString(),
        },
        {
            emoji: '👍',
            direction: 'inbound',
            by: { type: 'contact', name: 'Ayşe' },
            at: new Date().toISOString(),
        },
    ];
    const sent: unknown[] = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const p = new URL(req.url).pathname.replace('/api/v1', '');
        if (p === '/me')
            return json({
                data: {
                    permissions: [
                        'conversations.read_all',
                        'conversations.reply',
                        'messages.send',
                    ],
                    user: { id: 'u1', name: 'Mehmet' },
                },
                meta,
            });
        if (p === `/conversations/${CID}`)
            return json({ data: conversation(true), meta });
        if (p === `/conversations/${CID}/messages`) {
            if (req.method === 'POST') {
                const body = JSON.parse(await req.text());
                sent.push(body);
                stored = stored.filter((r) => r.direction !== 'outbound');
                if (body.reaction.emoji)
                    stored.push({
                        emoji: body.reaction.emoji,
                        direction: 'outbound',
                        by: { type: 'member', member_id: 'u1', name: 'Mehmet' },
                        at: new Date().toISOString(),
                    });
                return json({ data: message('r1', ''), meta }, 202);
            }
            return json({
                data: [
                    message('m2', 'Siparişim ne zaman gelir?', {
                        wamid: 'wamid.m2',
                        reactions: stored,
                    }),
                ],
                meta,
            });
        }
        return json({ data: [], meta });
    });
    await render(wrap(<ConversationView id={CID} native />));
    const badge = await screen.findByTestId('reaction-badge');
    // The customer's emoji first, the count when both reacted.
    expect(badge).toHaveTextContent('👍❤️2');
    expect(badge.props.accessibilityLabel).toBe('Reactions: 👍 Ayşe, ❤️ You');

    await fireEvent.press(badge);
    expect(await screen.findByTestId('reaction-row-inbound')).toBeTruthy();
    expect(screen.getByTestId('reaction-row-outbound')).toHaveTextContent(
        /You/,
    );

    // A new emoji replaces ours, optimistically.
    await holdMessage(/Siparişim/);
    await fireEvent.press(await screen.findByTestId('react-😂'));
    await waitFor(() =>
        expect(screen.getByTestId('reaction-badge')).toHaveTextContent('👍😂2'),
    );
    expect(sent[0]).toEqual({
        type: 'reaction',
        reaction: { message_id: 'm2', emoji: '😂' },
    });
    // The same emoji again removes it.
    await holdMessage(/Siparişim/);
    await fireEvent.press(await screen.findByTestId('react-😂'));
    await waitFor(() =>
        expect(sent[1]).toEqual({
            type: 'reaction',
            reaction: { message_id: 'm2', emoji: '' },
        }),
    );
    await waitFor(() =>
        expect(screen.getByTestId('reaction-badge')).toHaveTextContent('👍'),
    );
});

test('a message the customer deleted is a line that explains itself', async () => {
    mockWidth = 390;
    extraMessages = [
        message('gone', '', {
            type: 'unsupported',
            unsupported_kind: 'revoke',
        }),
        message('edited', '', {
            type: 'unsupported',
            unsupported_kind: 'edit',
        }),
        message('poll', '', {
            type: 'unsupported',
            unsupported_kind: 'poll_creation',
        }),
    ];
    await render(wrap(<ConversationView id={CID} native />));
    const line = await screen.findByTestId('customer-notice-gone');
    expect(line.props.accessibilityLabel).toMatch(
        /^The customer deleted a message · \d/,
    );
    // Nothing to answer, react to or copy.
    expect(line.props.accessibilityActions).toBeUndefined();
    await fireEvent.press(line);
    expect(
        await screen.findByText(
            'WhatsApp does not say which message was deleted.',
        ),
    ).toBeTruthy();
    expect(screen.getByTestId('customer-notice-edited')).toHaveTextContent(
        /^The customer edited a message/,
    );
    expect(screen.getByText(/The customer sent a poll/)).toBeTruthy();
});
