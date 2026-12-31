import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react-native';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import { FeedbackEngine, openFeedbackForms } from '@/features/feedback/engine';
import { assistantWorked, FeedbackInChat } from '@/features/feedback/in-chat';
import {
    asked,
    moduleName,
    moduleOfPath,
    quiet,
    questionText,
} from '@/features/feedback/logic';
import { dictionaries } from '@/i18n/messages';
import { I18nProvider } from '@/i18n/i18n';
import { createTranslator } from '@/i18n/translate';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui/kit';
import { WorkspaceProvider } from '@/workspace/workspaces';

jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-clipboard', () => ({}));
jest.mock('expo-sharing', () => ({}));
jest.mock('expo-audio', () => ({
    useAudioPlayer: () => ({}),
    useAudioPlayerStatus: () => ({}),
}));
jest.mock('expo-video', () => ({
    useVideoPlayer: () => ({}),
    VideoView: () => null,
}));
let mockPath = '/campaigns';
jest.mock('expo-router', () => ({ usePathname: () => mockPath }));

const WS = 'app.messora.tech~t1';
const json = (data: unknown) =>
    new Response(JSON.stringify({ data, meta: { request_id: 'r' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
    });
const text = (key: string, below: number | null = null) => ({
    key,
    type: 'text',
    text: key === 'liked' ? 'What helped in {module}?' : key,
    below,
});
const form = {
    kind: 'module',
    version: 2,
    parts: [
        {
            module: 'inbox',
            unused: false,
            questions: [
                text('liked'),
                { key: 'score', type: 'score', text: 'Score', below: null },
                text('struggle', 6),
                text('wish'),
            ],
        },
    ],
    publish: {
        version: 1,
        text: 'May we share it?',
        answer_key: 'liked',
        displays: [{ key: 'anonymous', shown_as: '' }],
    },
    listing: null,
};

let calls: { method: string; path: string; body: string }[] = [];
let state: Record<string, unknown>;

function mockApi(extra: Record<string, unknown> = {}) {
    calls = [];
    state = {
        enabled: true,
        frequency: 'monthly',
        invitation_due: false,
        forms: ['module', 'general'],
        modules: ['inbox', 'something-new'],
        attachments: {
            max_bytes: 1e7,
            max_files: 3,
            allowed_types: ['image/png'],
        },
        ...extra,
    };
    globalThis.fetch = jest.fn(async (input: unknown) => {
        const req = input as Request;
        const path = new URL(req.url).pathname.replace('/api/v1', '');
        calls.push({ method: req.method, path, body: await req.text() });
        if (path === '/feedback/form') return json(form);
        if (path === '/feedback/invitation') return json({ form });
        return json(state);
    }) as typeof fetch;
}

async function show() {
    await writeSession(WS, {
        accessToken: 'msa_x',
        refreshToken: 'msr_x',
        accessExpiresAt: Date.now() + 3600_000,
    } as never);
    const client = new QueryClient({
        defaultOptions: {
            queries: { retry: false, gcTime: Infinity },
            mutations: { gcTime: Infinity },
        },
    });
    return render(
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
                                } as never,
                            ],
                            activeId: WS,
                        }}
                    >
                        <ThemeProvider>
                            <I18nProvider>
                                <ToastProvider>
                                    <FeedbackEngine />
                                    <FeedbackInChat />
                                </ToastProvider>
                            </I18nProvider>
                        </ThemeProvider>
                    </WorkspaceProvider>
                </QueryClientProvider>
            </PreferencesProvider>
        </SafeAreaProvider>,
    );
}

// Expo UI's host takes no touches in tests: call the handlers inside a sheet.
const tap = (id: string) =>
    act(async () => {
        const props = screen.getByTestId(id).props as {
            onClick: (e: object) => void;
        };
        props.onClick({ stopPropagation() {}, nativeEvent: {} });
    });
const write = (id: string, value: string) =>
    act(async () => {
        const props = screen.getByTestId(id).props as {
            onChangeText: (v: string) => void;
        };
        props.onChangeText(value);
    });

beforeEach(() => {
    AppState.currentState = 'active';
});
afterEach(() => jest.useRealTimers());

test('modules are named as in the menu', () => {
    const t = createTranslator(dictionaries.tr, 'tr');
    expect(moduleName(t, 'ai-assistant')).toBe(dictionaries.tr.nav.assistant);
    expect(questionText(t, '{module} nasıl?', 'inbox')).toBe(
        'Gelen kutusu nasıl?',
    );
    expect(moduleOfPath('/inbox/123')).toBe('inbox');
    expect(moduleOfPath('/agents')).toBe('ai-agents');
    expect(moduleOfPath('/settings')).toBeNull();
});

test('an invitation waits for a quiet moment', () => {
    const calm = {
        path: '/campaigns',
        active: true,
        keyboard: false,
        sheet: false,
        sinceTypedMs: 60_000,
    };
    expect(quiet(calm)).toBe(true);
    // Without Ora the notifications are a tab with an address of its own.
    expect(quiet({ ...calm, path: '/alerts' })).toBe(true);
    for (const now of [
        { path: '/campaigns/new' },
        { path: '/inbox/1' },
        { active: false },
        { keyboard: true },
        { sheet: true },
        { sinceTypedMs: 1000 },
    ])
        expect(quiet({ ...calm, ...now })).toBe(false);
    expect(asked({ below: 6 }, 5)).toBe(true);
    expect(asked({ below: 6 }, 6)).toBe(false);
});

test('a form keeps what was written and sends only what was asked', async () => {
    mockApi();
    await show();
    await waitFor(() =>
        expect(calls.some((c) => c.path === '/feedback')).toBe(true),
    );
    await waitFor(async () => {
        await act(async () => openFeedbackForms());
        expect(screen.getByTestId('feedback-pick-inbox')).toBeTruthy();
    });
    // A module this version has no name for is not offered.
    expect(screen.queryByTestId('feedback-pick-something-new')).toBeNull();
    await tap('feedback-pick-inbox');
    await waitFor(() => screen.getByTestId('feedback-liked-0'));
    expect(screen.getAllByText(/What helped in Inbox\?/).length).toBeTruthy();

    // Without a score nothing is sent.
    await tap('feedback-forms-send');
    expect(screen.getByTestId('feedback-score-0-error')).toBeTruthy();
    expect(calls.some((c) => c.path === '/feedback/responses')).toBe(false);

    await tap('feedback-score-0-5');
    await write('feedback-struggle-0', 'Slow');
    await tap('feedback-score-0-6');
    expect(screen.queryByTestId('feedback-struggle-0')).toBeNull();
    await write('feedback-liked-0', 'All in one');
    // The permission starts unticked, and shows the text once ticked.
    expect(screen.queryByTestId('feedback-publish-preview')).toBeNull();
    await tap('feedback-publish-consent');
    expect(screen.getByTestId('feedback-publish-preview')).toBeTruthy();
    await tap('feedback-forms-send');
    await waitFor(() =>
        expect(calls.some((c) => c.path === '/feedback/responses')).toBe(true),
    );
    expect(
        JSON.parse(calls.find((c) => c.path === '/feedback/responses')!.body),
    ).toEqual({
        kind: 'module',
        version: 2,
        invited: false,
        parts: [
            {
                module: 'inbox',
                score: 6,
                answers: { liked: 'All in one' },
                publish: {
                    version: 1,
                    display: 'anonymous',
                    text: 'All in one',
                },
            },
        ],
    });
});

test('the invitation is a card first, and Later puts it off', async () => {
    jest.useFakeTimers();
    mockApi({ invitation_due: true });
    await show();
    await act(async () => {
        await jest.advanceTimersByTimeAsync(15_000);
    });
    expect(screen.queryByTestId('feedback-invite')).toBeNull();
    await act(async () => {
        await jest.advanceTimersByTimeAsync(15_000);
    });
    expect(screen.getByTestId('feedback-invite')).toBeTruthy();
    expect(screen.queryByTestId('feedback-liked-0')).toBeNull();
    await fireEvent.press(screen.getByTestId('feedback-later'));
    await act(async () => {
        await jest.advanceTimersByTimeAsync(100);
    });
    expect(screen.queryByTestId('feedback-invite')).toBeNull();
    expect(calls.some((c) => c.path === '/feedback/invitation/later')).toBe(
        true,
    );
});

test('after a piece of work the card stands in the chat, once', async () => {
    mockPath = '/assistant/t1';
    mockApi({ invitation_due: true });
    await show();
    await waitFor(() =>
        expect(calls.some((c) => c.path === '/feedback')).toBe(true),
    );
    await waitFor(async () => {
        await act(async () => assistantWorked());
        expect(screen.getByTestId('feedback-invite')).toBeTruthy();
    });
    await act(async () => assistantWorked());
    expect(calls.filter((c) => c.path === '/feedback/invitation')).toHaveLength(
        1,
    );
    await fireEvent.press(screen.getByTestId('feedback-later'));
    await waitFor(() =>
        expect(screen.queryByTestId('feedback-invite')).toBeNull(),
    );
    await waitFor(() =>
        expect(calls.some((c) => c.path === '/feedback/invitation/later')).toBe(
            true,
        ),
    );
    mockPath = '/campaigns';
});
