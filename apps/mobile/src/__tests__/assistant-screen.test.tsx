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
import { AssistantScreen } from '@/features/assistant/assistant-screen';
import { AssistantChat } from '@/features/assistant/chat';
import { onAssistantWork } from '@/features/feedback/in-chat';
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

let mockWidth = 1194;
jest.mock('@/design/layout', () => {
    const actual = jest.requireActual('@/design/layout');
    return {
        ...actual,
        useLayout: () => actual.layoutFor(mockWidth, 834),
    };
});

// The streaming operations go through expo/fetch (a readable body).
const mockStream = jest.fn();
jest.mock('expo/fetch', () => ({
    fetch: (...args: unknown[]) => mockStream(...args),
}));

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
const mockPick = jest.fn();
jest.mock('@/features/library/pick-file', () => ({
    pickLocalFiles: (...args: unknown[]) => mockPick(...args),
}));
const mockUpload = jest.fn();
jest.mock('@/api/upload', () => ({
    uploadFile: (...args: unknown[]) => mockUpload(...args),
    UploadCancelled: class extends Error {},
}));
const mockShare = jest.fn(async (_: unknown) => undefined);
jest.mock('@/features/inbox/media', () => ({
    ...jest.requireActual('@/features/inbox/media'),
    downloadAndShare: (a: unknown) => mockShare(a),
}));

const WS = 'app.messora.tech~t1';
const meta = { request_id: 'r' };
const usage = {
    input_tokens: 0,
    output_tokens: 0,
    credits: 0,
    steps: 0,
    tool_calls: 0,
};
const thread = {
    id: 't1',
    title: 'Contacts',
    created_at: '2026-11-29T00:00:00Z',
    updated_at: '2026-11-29T00:00:00Z',
    last_message_at: '2026-11-29T00:00:00Z',
};

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

function sse(events: [string, unknown][]) {
    const enc = new TextEncoder();
    const chunks = events.map(
        ([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`,
    );
    let i = 0;
    return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'text/event-stream' }),
        json: async () => ({}),
        body: {
            getReader: () => ({
                read: async () =>
                    i < chunks.length
                        ? { done: false, value: enc.encode(chunks[i++]!) }
                        : { done: true, value: undefined },
            }),
        },
    };
}

let available = true;
let readsImages = true;
/** A server from before the assistant's files. */
let oldServer = false;
/** What GET /assistant/files/{id} answers. */
let storedFile: unknown;
let threads: (typeof thread)[] = [];
/** What GET /assistant/threads/t1 answers (the stored messages). */
let stored: unknown[] = [];

function mockApi() {
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        switch (`${req.method} ${url.pathname}`) {
            case 'GET /api/v1/me':
                return json({
                    data: { permissions: [], user: { name: 'Ayşe Yılmaz' } },
                    meta,
                });
            case 'GET /api/v1/assistant/info':
                return json({
                    data: {
                        available,
                        reason: available ? null : 'credits_exhausted',
                        in_plan: true,
                        model: 'm',
                        tools: [
                            {
                                name: 'contacts_list',
                                title: 'List contacts',
                                category: 'contacts',
                                write: false,
                            },
                        ],
                        ...(oldServer ? {} : { reads_images: readsImages }),
                        limits: {
                            max_steps: 8,
                            max_message_length: 4000,
                            ...(oldServer
                                ? {}
                                : { max_files: 5, max_file_bytes: 20 << 20 }),
                        },
                    },
                    meta,
                });
            case 'GET /api/v1/assistant/threads':
                return json({ data: threads, meta });
            case 'POST /api/v1/assistant/threads':
                return json({ data: thread, meta }, 201);
            case 'GET /api/v1/assistant/threads/t1':
                return json({ data: { thread, messages: stored }, meta });
            case 'GET /api/v1/assistant/files/f1':
                return json({ data: storedFile, meta });
            case 'DELETE /api/v1/assistant/files/f1':
                return new Response(null, { status: 204 });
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
    available = true;
    readsImages = true;
    oldServer = false;
    threads = [];
    stored = [];
    mockPush.mockClear();
    mockStream.mockReset();
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mockApi();
});
afterEach(() => jest.restoreAllMocks());

test('starting a campaign shows the estimated cost; unknown fields are passed over', async () => {
    mockWidth = 1194;
    const part = {
        type: 'tool',
        id: 'call1',
        name: 'schedule_campaign',
        title: 'Start or schedule a campaign',
        write: true,
        state: 'pending',
        args: {},
        people: { count: 16 },
        cost: { amount: '1.5', currency: 'USD', unpriced: 2 },
        something_new: { a: [1] },
    };
    const user = {
        id: 'u1',
        role: 'user',
        status: 'complete',
        parts: [{ type: 'text', text: 'Start it' }],
        created_at: thread.created_at,
        error_code: null,
        usage,
    };
    mockStream.mockImplementationOnce(async () => {
        stored = [
            user,
            {
                ...user,
                id: 'a1',
                role: 'assistant',
                status: 'pending_approval',
                parts: [part],
            },
        ];
        return sse([
            ['message', user],
            ['start', { message_id: 'a1' }],
            ['tool', part],
        ]);
    });
    await render(wrap(<AssistantScreen />));
    expect(
        await screen.findByTestId('assistant-suggestion-contacts'),
    ).toBeTruthy();
    await fireEvent.changeText(
        screen.getByTestId('assistant-input'),
        'Start it',
    );
    await fireEvent.press(screen.getByTestId('assistant-send'));
    expect(await screen.findByText(/Estimated Meta cost/)).toBeTruthy();
    expect(screen.getByText(/At least .*1\.50/)).toBeTruthy();
});

test('asks a question, streams the answer and approves a write tool', async () => {
    mockWidth = 1194;
    const pendingTool = {
        type: 'tool',
        id: 'call1',
        name: 'create_contact',
        title: 'Create a contact',
        write: true,
        state: 'pending',
        args: { name: 'Ayşe' },
    };
    const user = {
        id: 'u1',
        role: 'user',
        status: 'complete',
        parts: [{ type: 'text', text: 'Add Ayşe' }],
        created_at: thread.created_at,
        error_code: null,
        usage,
    };
    const answer = (status: string, parts: unknown[]) => ({
        ...user,
        id: 'a1',
        role: 'assistant',
        status,
        parts,
    });
    const intro = { type: 'text', text: 'I will **add** her.' };
    const doneTool = {
        ...pendingTool,
        state: 'done',
        args: undefined,
        summary: { count: 1 },
    };
    mockStream
        .mockImplementationOnce(async () => {
            // What the API stores while the run waits for the approval.
            stored = [user, answer('pending_approval', [intro, pendingTool])];
            return sse([
                ['message', user],
                ['start', { message_id: 'a1' }],
                ['text', { delta: intro.text }],
                ['tool', pendingTool],
            ]);
        })
        .mockImplementationOnce(async () => {
            const final = answer('complete', [
                intro,
                doneTool,
                { type: 'text', text: 'Done.' },
            ]);
            stored = [user, final];
            return sse([
                ['start', { message_id: 'a1' }],
                ['tool', doneTool],
                ['text', { delta: 'Done.' }],
                ['done', { message: final }],
            ]);
        });
    const worked = jest.fn();
    const off = onAssistantWork(worked);
    await render(wrap(<AssistantScreen />));
    expect(await screen.findByText('No chats yet.')).toBeTruthy();
    expect(
        await screen.findByText('Hello Ayşe, what shall we do?'),
    ).toBeTruthy();
    // The info has loaded: the suggestions only show when it can answer.
    expect(
        await screen.findByTestId('assistant-suggestion-contacts'),
    ).toBeTruthy();
    await fireEvent.changeText(
        screen.getByTestId('assistant-input'),
        'Add Ayşe',
    );
    await fireEvent.press(screen.getByTestId('assistant-send'));

    expect(await screen.findByText('Add Ayşe to the contacts?')).toBeTruthy();
    expect(screen.getByText('Ora waits for your approval')).toBeTruthy();
    expect(screen.getByTestId('assistant-tool-details')).toBeTruthy();
    const [url, init] = mockStream.mock.calls[0]!;
    expect(url).toBe(
        'https://app.messora.tech/api/v1/assistant/threads/t1/messages',
    );
    expect(init.headers.Authorization).toBe('Bearer tok');
    expect(JSON.parse(init.body)).toMatchObject({
        text: 'Add Ayşe',
        locale: 'en',
    });

    // Feedback is not thought of while a call waits, only once it is done.
    expect(worked).not.toHaveBeenCalled();
    await fireEvent.press(await screen.findByTestId('assistant-approve'));
    expect(await screen.findByText('Done.')).toBeTruthy();
    await waitFor(() => expect(worked).toHaveBeenCalledTimes(1));
    off();
    const [url2, init2] = mockStream.mock.calls[1]!;
    expect(url2).toBe(
        'https://app.messora.tech/api/v1/assistant/threads/t1/tool-calls/call1',
    );
    expect(JSON.parse(init2.body)).toEqual({
        approve: true,
        locale: 'en',
        file_locale: 'en',
    });
    expect(screen.queryByTestId('assistant-approval')).toBeNull();
    // A finished step is its name and how it went, nothing else.
    expect(screen.getByText('1 item')).toBeTruthy();
    expect(screen.queryByTestId('assistant-tool-details')).toBeNull();
});

const assistantMessage = (parts: unknown[], id = 'a1') => ({
    id,
    role: 'assistant',
    status: 'complete',
    parts,
    created_at: thread.created_at,
    error_code: null,
    usage,
});

test('a question is answered with a tap, once', async () => {
    const question = {
        kind: 'multiple',
        text: 'Which ones?',
        options: [
            { id: '1', label: 'First' },
            { id: '2', label: 'Second' },
        ],
        allow_other: true,
        state: 'open',
        selected: [],
    };
    const part = { type: 'question', id: 'q1', text: 'fallback', question };
    stored = [assistantMessage([part])];
    const locked = assistantMessage([
        {
            ...part,
            question: { ...question, state: 'answered', selected: ['2'] },
        },
    ]);
    mockStream.mockImplementationOnce(async () => {
        stored = [locked];
        return sse([
            ['updated', { message: locked }],
            ['start', { message_id: 'a2' }],
            ['done', { message: assistantMessage([], 'a2') }],
        ]);
    });
    await render(wrap(<AssistantChat threadId="t1" />));
    expect(await screen.findByText('Which ones?')).toBeTruthy();
    // The text for older apps is not shown twice.
    expect(screen.queryByText('fallback')).toBeNull();
    await fireEvent.press(screen.getByTestId('assistant-question-send'));
    expect(mockStream).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('assistant-option-2'));
    await fireEvent.press(screen.getByTestId('assistant-question-send'));
    await waitFor(() => expect(mockStream).toHaveBeenCalled());
    expect(screen.queryByTestId('assistant-question-send')).toBeNull();
    const [url, init] = mockStream.mock.calls[0]!;
    expect(url).toBe(
        'https://app.messora.tech/api/v1/assistant/threads/t1/questions/q1/answer',
    );
    expect(JSON.parse(init.body)).toEqual({
        option_ids: ['2'],
        locale: 'en',
        file_locale: 'en',
        page: '/mobile',
    });
    expect(screen.queryByTestId('assistant-question-send')).toBeNull();
});

test('a table sorts, searches, pages and opens a record', async () => {
    const id = (i: number) =>
        `019a8c2e-4f1b-7a02-9c3d-5e7a1000${String(i).padStart(4, '0')}`;
    stored = [
        assistantMessage([
            {
                type: 'table',
                id: 't',
                text: 'fallback',
                table: {
                    title: 'Contacts by messages',
                    columns: [
                        { label: 'Name', kind: 'text' },
                        { label: 'Messages', kind: 'number' },
                    ],
                    rows: Array.from({ length: 12 }, (_, i) => ({
                        cells: [`Person ${i}`, i * 1000],
                        href: `/contacts/${id(i)}`,
                    })),
                    partial: true,
                },
            },
        ]),
    ];
    await render(wrap(<AssistantChat threadId="t1" />));
    expect(await screen.findByText('Contacts by messages')).toBeTruthy();
    expect(screen.getAllByTestId('assistant-table-row')).toHaveLength(10);
    expect(screen.getByText('Page 1 of 2')).toBeTruthy();
    expect(screen.getByText(/there are more records/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('assistant-table-sort-1'));
    await fireEvent.press(screen.getByTestId('assistant-table-sort-1'));
    expect(screen.getByText('11,000')).toBeTruthy();
    await fireEvent.changeText(
        screen.getByTestId('assistant-table-search'),
        'person 7',
    );
    const rows = screen.getAllByTestId('assistant-table-row');
    expect(rows).toHaveLength(1);
    await fireEvent.press(rows[0]!);
    expect(mockPush).toHaveBeenCalledWith(`/contacts/${id(7)}`);
});

test.each(['line', 'bar', 'stacked_bar', 'donut'])(
    'a %s chart has its numbers as a table too',
    async (type) => {
        stored = [
            assistantMessage([
                {
                    type: 'chart',
                    id: 'c',
                    text: 'fallback',
                    chart: {
                        type,
                        title: 'Read rate',
                        unit: 'ratio',
                        category_kind: 'text',
                        categories: ['A', 'B'],
                        series: [{ label: 'Rate', values: [0.5, null] }],
                        partial: false,
                    },
                },
            ]),
        ];
        await render(wrap(<AssistantChat threadId="t1" />));
        expect(await screen.findByText('Read rate')).toBeTruthy();
        await fireEvent.press(screen.getByTestId('assistant-chart-table'));
        expect(screen.getAllByTestId('assistant-table-row')).toHaveLength(2);
        expect(screen.getByText('50%')).toBeTruthy();
    },
);

test('explains why the assistant cannot answer, without a purchase link', async () => {
    available = false;
    mockWidth = 1194;
    await render(wrap(<AssistantScreen />));
    expect(await screen.findByTestId('assistant-unavailable')).toBeTruthy();
    expect(screen.getByText('The Ora credits are used up')).toBeTruthy();
    expect(screen.queryByText(/plan|buy|upgrade/i)).toBeNull();
});

test('phones list the chats and push one', async () => {
    mockWidth = 390;
    threads = [thread];
    await render(wrap(<AssistantScreen />));
    await fireEvent.press(await screen.findByTestId('assistant-thread-t1'));
    expect(mockPush).toHaveBeenCalledWith('/assistant/t1');
    // A suggestion starts a chat with its question.
    await fireEvent.press(
        await screen.findByTestId('assistant-suggestion-contacts'),
    );
    expect(mockPush).toHaveBeenCalledWith('/assistant/new?ask=contacts');
    await fireEvent.press(screen.getByTestId('assistant-new'));
    expect(mockPush).toHaveBeenCalledWith('/assistant/new');
});

test('a chat is renamed from its long-press menu', async () => {
    mockWidth = 390;
    threads = [thread];
    const patches: unknown[] = [];
    const fetchMock = globalThis.fetch as jest.Mock;
    const answer = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input: Request) => {
        if (input.method === 'PATCH') {
            patches.push(await input.clone().json());
            return json({ data: { ...thread, title: 'Orders' }, meta });
        }
        return answer(input);
    });
    await render(wrap(<AssistantScreen />));
    expect(await screen.findByTestId('assistant-thread-t1')).toBeTruthy();
    // The native menu's items render as buttons in tests.
    const rename = screen.container.queryAll(
        (n) => n.props.label === 'Rename',
    )[0]!;
    await fireEvent(rename, 'buttonPress');
    // In tests the native sheet's host takes no touches (pointerEvents
    // none): call the field's and the button's handlers directly.
    const input = await screen.findByTestId('assistant-rename-input');
    await act(async () => input.props.onChangeText('Orders'));
    await act(async () =>
        screen
            .getByTestId('assistant-rename-save')
            .props.onClick?.({ nativeEvent: {} }),
    );
    await waitFor(() => expect(patches).toEqual([{ title: 'Orders' }]));
});

const givenFile = {
    id: 'f1',
    kind: 'upload',
    status: 'reading',
    name: 'orders.csv',
    mime_type: 'text/csv',
    size_bytes: 2048,
    partial: false,
};

const menuItem = (label: string) =>
    screen.container.queryAll((n) => n.props.label === label)[0]!;

/** Chooses files from a source of the paperclip's menu. */
async function attach(files: { filename: string; mimeType: string }[]) {
    mockPick.mockResolvedValueOnce({
        kind: 'files',
        files: files.map((f) => ({ uri: `file:///${f.filename}`, ...f })),
    });
    await fireEvent(menuItem('Files'), 'buttonPress');
}

test('a file is read, then sent on its own', async () => {
    mockUpload.mockResolvedValueOnce(givenFile);
    storedFile = { ...givenFile, status: 'ready' };
    const sent = {
        ...assistantMessage(
            [{ type: 'file', id: 'f1', file: storedFile }],
            'u1',
        ),
        role: 'user',
    };
    mockStream.mockImplementationOnce(async () => {
        stored = [sent];
        return sse([['message', sent]]);
    });
    await render(wrap(<AssistantChat threadId="t1" />));
    await screen.findByTestId('assistant-attach');
    expect(
        screen.getByTestId('assistant-send').props.accessibilityState.disabled,
    ).toBe(true);
    await attach([{ filename: 'orders.csv', mimeType: 'text/csv' }]);
    // It cannot go before it is read.
    expect(await screen.findByTestId('assistant-given-reading')).toBeTruthy();
    expect(
        screen.getByTestId('assistant-send').props.accessibilityState.disabled,
    ).toBe(true);
    expect(mockUpload.mock.calls[0]![1]).toBe(
        '/assistant/files?filename=orders.csv',
    );
    expect(mockPick).toHaveBeenLastCalledWith(
        'files',
        expect.objectContaining({ limit: 5, videos: false }),
    );
    expect(
        await screen.findByTestId('assistant-given-ready', undefined, {
            timeout: 4000,
        }),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId('assistant-send'));
    expect(await screen.findByTestId('assistant-sent-files')).toBeTruthy();
    expect(screen.queryByTestId('assistant-given-ready')).toBeNull();
    expect(JSON.parse(mockStream.mock.calls[0]![1].body)).toMatchObject({
        text: '',
        file_ids: ['f1'],
        file_locale: 'en',
    });
});

test('says why a file was not read and that pictures are not seen', async () => {
    readsImages = false;
    mockUpload.mockResolvedValueOnce({
        ...givenFile,
        name: 'scan.png',
        mime_type: 'image/png',
        status: 'failed',
        problem: 'password',
    });
    await render(wrap(<AssistantChat threadId="t1" />));
    await screen.findByTestId('assistant-attach');
    await attach([{ filename: 'scan.png', mimeType: 'image/png' }]);
    expect(await screen.findByTestId('assistant-given-failed')).toBeTruthy();
    expect(screen.getByText(/The file has a password/)).toBeTruthy();
    expect(screen.getByTestId('assistant-blind')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('assistant-given-remove'));
    expect(screen.queryByTestId('assistant-given-failed')).toBeNull();
    expect(screen.queryByTestId('assistant-blind')).toBeNull();
});

test('a prepared file is followed until it can be downloaded', async () => {
    const file = {
        id: 'f1',
        kind: 'export',
        status: 'preparing',
        name: 'contacts.xlsx',
        mime_type:
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        size_bytes: 0,
        partial: false,
    };
    storedFile = {
        ...file,
        status: 'ready',
        size_bytes: 4096,
        rows: 20000,
        partial: true,
        expires_at: '2027-01-07T10:00:00Z',
    };
    stored = [assistantMessage([{ type: 'file', id: 'f1', file }])];
    await render(wrap(<AssistantChat threadId="t1" />));
    expect(await screen.findByTestId('assistant-file-ready')).toBeTruthy();
    expect(screen.getByText(/XLSX · 20000 rows/)).toBeTruthy();
    expect(screen.getByText(/Not every record/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('assistant-download'));
    await waitFor(() =>
        expect(mockShare).toHaveBeenCalledWith(
            expect.objectContaining({
                uri: 'https://app.messora.tech/api/v1/assistant/files/f1/content',
                filename: 'contacts.xlsx',
            }),
        ),
    );
});

test('a server from before the files: no paperclip, no field it refuses', async () => {
    oldServer = true;
    const pending = {
        type: 'tool',
        id: 'call1',
        name: 'create_contact',
        write: true,
        state: 'pending',
        args: { name: 'Ayşe' },
    };
    const waits = {
        ...assistantMessage([pending]),
        status: 'pending_approval',
    };
    mockStream.mockImplementation(async () => {
        stored = [waits];
        return sse([['done', { message: waits }]]);
    });
    await render(wrap(<AssistantChat threadId="t1" />));
    // The info has loaded: the suggestions only show when it can answer.
    await screen.findByTestId('assistant-suggestion-contacts');
    expect(screen.queryByTestId('assistant-attach')).toBeNull();
    await fireEvent.changeText(screen.getByTestId('assistant-input'), 'Hi');
    await fireEvent.press(screen.getByTestId('assistant-send'));
    await fireEvent.press(await screen.findByTestId('assistant-approve'));
    await waitFor(() => expect(mockStream).toHaveBeenCalledTimes(2));
    const bodies = mockStream.mock.calls.map((c) => JSON.parse(c[1].body));
    expect(bodies).toEqual([
        { text: 'Hi', locale: 'en', page: '/mobile' },
        { approve: true, locale: 'en' },
    ]);
});
