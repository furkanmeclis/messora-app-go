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
            };
        }) => {
            const { View } = jest.requireActual('react-native');
            return (
                <View>
                    {typeof options?.headerTitle === 'function'
                        ? options.headerTitle()
                        : null}
                    {options?.headerRight?.()}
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
let requests: Request[] = [];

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
                    ],
                    user: { id: 'u1', name: 'Mehmet' },
                },
                meta,
            });
        if (p === '/conversations')
            return json({ data: [conversation(windowOpen)], meta });
        if (p === `/conversations/${CID}`)
            return json({ data: conversation(windowOpen), meta });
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

test('the template sender opens from the closed window', async () => {
    mockWidth = 390;
    windowOpen = false;
    await render(wrap(<ConversationView id={CID} native />));
    await fireEvent.press(await screen.findByTestId('composer-template'));
    expect(await screen.findByText('Templates')).toBeTruthy();
});

/** The native menu item (SwiftUI button) with this label. */
const menuItem = (label: string) =>
    screen.container.queryAll((n) => n.props.label === label)[0]!;

test('the message menu replies with a quote and shows message info', async () => {
    mockWidth = 390;
    await render(wrap(<ConversationView id={CID} native />));
    expect(await screen.findByText(/^Siparişim ne zaman gelir\?/)).toBeTruthy();
    // The header: name and the window countdown.
    expect(screen.getByTestId('chat-title')).toBeTruthy();
    expect(screen.getByTestId('window-state')).toHaveTextContent(
        /left to reply/,
    );

    await fireEvent(menuItem('Reply'), 'buttonPress');
    expect(await screen.findByTestId('reply-bar')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('composer-input'), 'Yarın');
    await fireEvent.press(screen.getByTestId('composer-send'));
    expect(outbox.snapshot[0]).toMatchObject({
        payload: { type: 'text', body: 'Yarın', replyTo: 'wamid.m2' },
    });
    expect(screen.queryByTestId('reply-bar')).toBeNull();

    await fireEvent(menuItem('Message info'), 'buttonPress');
    // The info sheet opens after the send's re-render settles; CI is slower.
    expect(
        await screen.findByText('Received', undefined, { timeout: 5000 }),
    ).toBeTruthy();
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
    const save = screen.container.queryAll(
        (n) => n.props.label === 'Save to gallery',
    );
    expect(save).toHaveLength(1);
    await fireEvent(save[0]!, 'buttonPress');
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
    // Emoji items are choices (a check on ours): toggles.
    await fireEvent(menuItem('😂'), 'isOnChange', {
        nativeEvent: { isOn: true },
    });
    await waitFor(() =>
        expect(screen.getByTestId('reaction-badge')).toHaveTextContent('👍😂2'),
    );
    expect(sent[0]).toEqual({
        type: 'reaction',
        reaction: { message_id: 'm2', emoji: '😂' },
    });
    // The same emoji again removes it.
    // Emoji items are choices (a check on ours): toggles.
    await fireEvent(menuItem('😂'), 'isOnChange', {
        nativeEvent: { isOn: true },
    });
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
