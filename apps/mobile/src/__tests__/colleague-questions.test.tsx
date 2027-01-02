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
import { ColleagueQuestions } from '@/features/colleague-questions/colleague-questions';
import { afterMessages } from '@/features/colleague-questions/logic';
import {
    MyQuestion,
    useQuestionsOfChat,
} from '@/features/colleague-questions/my-questions';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui/kit';
import { WorkspaceProvider } from '@/workspace/workspaces';

let mockPath = '/inbox';
jest.mock('expo-router', () => ({
    usePathname: () => mockPath,
    useRouter: () => ({ push: jest.fn() }),
}));
let mockEmit: (e: object) => void = () => undefined;
jest.mock('@/realtime/realtime', () => ({
    RESYNCED: 'realtime.resynced',
    useRealtimeState: () => 'connected',
    useRealtimeEvents: (fn: (channel: string, e: object) => void) => {
        mockEmit = (e) => fn('user:me', e);
    },
}));

/**
 * A tap inside a native sheet: in tests the sheet's host does not take
 * touches (pointerEvents none), so call the pressable's click handler.
 */
const tapInSheet = (el: { props: { onClick?: (e: object) => void } }) =>
    act(async () => el.props.onClick?.({ nativeEvent: {} }));

const WS = 'app.messora.tech~t1';
const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });
const question = (more: object = {}) => ({
    id: 'q1',
    mine: false,
    asker: { id: 'a', name: 'Ali Example' },
    colleague: { id: 'me', name: 'Me' },
    thread_id: null,
    question: 'When does it arrive?',
    status: 'waiting' as const,
    answer: '',
    suggested: null,
    customer: null,
    customer_hidden: false,
    reminded: false,
    expires_at: '2027-01-05T14:00:00Z',
    created_at: '2027-01-05T10:00:00Z',
    closed_at: null,
    seen: false,
    ...more,
});
const people = [
    { id: 'a', name: 'Ali Example', departments: [], status: 'available' },
    { id: 'b', name: 'Bea Example', departments: ['Sales'], status: 'busy' },
];

/** null: a server from before these questions. */
let list: object[] | null = [];
let sent: { path: string; body: unknown }[] = [];

function mockApi() {
    sent = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const path = new URL(req.url).pathname.replace('/api/v1', '');
        const meta = { request_id: 'r' };
        if (path === '/me')
            return json({
                data: { permissions: [], user: { id: 'me' } },
                meta,
            });
        if (list === null)
            return json(
                {
                    error: { code: 'NOT_FOUND', message: '', details: [] },
                    meta,
                },
                404,
            );
        if (path === '/colleagues') return json({ data: people, meta });
        if (req.method === 'GET') return json({ data: list, meta });
        sent.push({ path, body: await req.json().catch(() => null) });
        if (path.endsWith('/seen')) return new Response(null, { status: 204 });
        const q = list[0];
        list = [];
        return json({ data: q, meta });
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
    mockPath = '/inbox';
    list = [question()];
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mockApi();
});
afterEach(() => jest.restoreAllMocks());

test('a colleague’s question waits for a tap and is answered', async () => {
    await render(wrap(<ColleagueQuestions />));
    await screen.findByLabelText('Ali Example has a question for you');
    expect(screen.queryByTestId('colleague-question')).toBeNull();
    await fireEvent.press(screen.getByTestId('colleague-questions-pill'));
    await fireEvent.changeText(
        await screen.findByTestId('colleague-question-answer'),
        ' On Tuesday. ',
    );
    await tapInSheet(screen.getByTestId('colleague-question-send'));
    await waitFor(() =>
        expect(sent).toEqual([
            {
                path: '/colleague-questions/q1/answer',
                body: { text: 'On Tuesday.' },
            },
        ]),
    );
    await waitFor(() =>
        expect(screen.queryByTestId('colleague-questions-pill')).toBeNull(),
    );
});

test('somebody else is named', async () => {
    await render(wrap(<ColleagueQuestions />));
    await fireEvent.press(
        await screen.findByTestId('colleague-questions-pill'),
    );
    await tapInSheet(await screen.findByTestId('colleague-question-suggest'));
    const bea = await screen.findByTestId('colleague-b');
    // Not the one who asks.
    expect(screen.queryByTestId('colleague-a')).toBeNull();
    await tapInSheet(bea);
    await waitFor(() =>
        expect(sent).toEqual([
            {
                path: '/colleague-questions/q1/unknown',
                body: { suggested_id: 'b' },
            },
        ]),
    );
});

test('a customer the member may not see is not named', async () => {
    list = [question({ customer_hidden: true })];
    await render(wrap(<ColleagueQuestions />));
    await fireEvent.press(
        await screen.findByTestId('colleague-questions-pill'),
    );
    expect(
        await screen.findByText('It is about a customer you may not see.'),
    ).toBeTruthy();
});

test('a withdrawn question goes with the event', async () => {
    await render(wrap(<ColleagueQuestions />));
    await screen.findByTestId('colleague-questions-pill');
    list = [];
    await act(async () => mockEmit({ type: 'colleague_question.updated' }));
    await waitFor(() =>
        expect(screen.queryByTestId('colleague-questions-pill')).toBeNull(),
    );
});

test('an older server has none of it', async () => {
    list = null;
    await render(wrap(<ColleagueQuestions />));
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    expect(screen.queryByTestId('colleague-questions-pill')).toBeNull();
});

const MESSAGES = [
    { id: 'm1', created_at: '2027-01-05T09:00:00Z' },
    { id: 'm2', created_at: '2027-01-05T11:00:00Z' },
];

function Chat() {
    const at = useQuestionsOfChat('t1', MESSAGES, false);
    return at.get('m2')?.map((q) => <MyQuestion key={q.id} q={q} />);
}

test('the answer stands in the chat and counts as read', async () => {
    list = [
        question({
            mine: true,
            colleague: { id: 'b', name: 'Bea Example' },
            status: 'answered',
            answer: 'On Tuesday.',
            closed_at: '2027-01-05T12:00:00Z',
        }),
    ];
    await render(wrap(<Chat />));
    expect(await screen.findByText('On Tuesday.')).toBeTruthy();
    expect(screen.getByLabelText('Bea Example answered')).toBeTruthy();
    await waitFor(() =>
        expect(sent).toEqual([
            { path: '/colleague-questions/seen', body: { thread_id: 't1' } },
        ]),
    );
});

test('the one who was named is asked with a press', async () => {
    const q = question({
        mine: true,
        status: 'unknown',
        suggested: { id: 'c', name: 'Cem Example', sees_customer: false },
        customer: { conversation_id: 'c1', name: 'Ada Example' },
        colleague: { id: 'b', name: 'Bea Example' },
        closed_at: '2027-01-05T12:00:00Z',
        seen: true,
    });
    await render(wrap(<MyQuestion q={q} />));
    await screen.findByText(
        'Cem Example may not see this customer: only your question goes.',
    );
    await tapInSheet(screen.getByTestId('colleague-question-forward'));
    await waitFor(() =>
        expect(sent.at(-1)?.path).toBe('/colleague-questions/q1/forward'),
    );
});

test('a question stands where it ended', () => {
    const at = afterMessages(
        [
            question(),
            question({ id: 'q2', created_at: '2020-01-01T00:00:00Z' }),
        ],
        MESSAGES,
    );
    expect(at.get('m1')?.map((q) => q.id)).toEqual(['q2', 'q1']);
    expect(afterMessages([question()], []).size).toBe(0);
});
