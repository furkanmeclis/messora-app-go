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
import { QuestionsScreen } from '@/features/questions/questions-screen';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui/kit';
import { WorkspaceProvider } from '@/workspace/workspaces';

const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
    useLocalSearchParams: () => mockParams,
    useRouter: () => ({
        push: mockPush,
        navigate: mockPush,
        back: jest.fn(),
        replace: jest.fn(),
        canGoBack: () => true,
    }),
    Stack: { Screen: () => null },
}));

/**
 * A tap inside a native sheet: in tests the sheet's host does not take
 * touches (pointerEvents none), so call the pressable's click handler.
 */
const tapInSheet = (el: { props: { onClick?: (e: object) => void } }) =>
    act(async () => el.props.onClick?.({ nativeEvent: {} }));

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

let sent: { path: string; body: unknown }[] = [];
let permissions: string[] = [];
let questions: object[] = [];
let warnings: string[] = [];

const question = (id: string, text: string, more: object = {}) => ({
    id,
    question: text,
    asked: 3,
    last_asked_at: '2026-12-20T08:00:00Z',
    conversation_id: '019a8c2e-4f1b-7a01-9c3d-5e7a10000006',
    wordings: 1,
    closed: false,
    profiles: [{ id: 'p1', name: 'Support' }],
    answer: null,
    ...more,
});

const waiting = (writer: string) => ({
    id: 'a1',
    status: 'pending',
    question: 'Do you wrap gifts?',
    answer: 'Yes, for free.',
    via: 'panel',
    asked: 0,
    used: 0,
    written_by: { id: writer, name: 'Deniz' },
    written_at: '2026-12-20T09:00:00Z',
    decided_by: null,
    decided_at: null,
    reason: '',
    question_id: 'q1',
    document_id: null,
    source: null,
});

function mockApi() {
    sent = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        const path = url.pathname.replace('/api/v1', '');
        const meta = { request_id: 'r' };
        if (path === '/me')
            return json({ data: { permissions, user: { id: 'me' } }, meta });
        if (req.method === 'GET') return json({ data: questions, meta });
        const body = await req.json().catch(() => null);
        sent.push({ path, body });
        if (path.endsWith('/check'))
            return json({
                data: {
                    ...(body as object),
                    warnings,
                    needs_approval: !permissions.includes('knowledge.manage'),
                    source_id: null,
                    list_name: 'Frequent questions',
                    unused_by: [],
                },
                meta,
            });
        return json({ data: {}, meta });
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
    mockParams = {};
    permissions = ['knowledge.answer'];
    warnings = [];
    questions = [question('q1', 'Do you wrap gifts?')];
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mockApi();
});
afterEach(() => jest.restoreAllMocks());

const openFirst = async () => {
    await render(wrap(<QuestionsScreen />));
    await fireEvent.press(await screen.findByTestId('question-row'));
    await screen.findByTestId('answer-sheet');
};
const changes = () => sent.filter((c) => !c.path.endsWith('/check'));

test('an answer is shown with its warnings before it is sent for approval', async () => {
    warnings = ['price'];
    await openFirst();
    expect(screen.queryByTestId('question-close')).toBeNull();
    await fireEvent.changeText(screen.getByTestId('answer-text'), 'Yes, $5.');
    await tapInSheet(screen.getByTestId('answer-check'));
    expect(await screen.findByTestId('warning-price')).toBeTruthy();
    expect(changes()).toEqual([]);
    expect(screen.getByText('Send for approval')).toBeTruthy();
    await tapInSheet(screen.getByTestId('answer-add'));
    await waitFor(() => expect(changes()).toHaveLength(1));
    expect(changes()[0]).toEqual({
        path: '/knowledge/questions/q1/answers',
        body: {
            question: 'Do you wrap gifts?',
            answer: 'Yes, $5.',
            scope: 'general',
            accepted_warnings: ['price'],
            list_name: 'Frequent questions',
        },
    });
});

test('an answer for one customer only is not added', async () => {
    await openFirst();
    await fireEvent.changeText(
        screen.getByTestId('answer-text'),
        'For you: yes',
    );
    await tapInSheet(screen.getByTestId('scope-customer'));
    expect(await screen.findByTestId('scope-refused')).toBeTruthy();
    // Nothing to check or add: the answer is written in the conversation.
    expect(screen.queryByTestId('answer-check')).toBeNull();
    await tapInSheet(screen.getByTestId('scope-conversation'));
    expect(mockPush).toHaveBeenCalledWith(
        '/inbox/019a8c2e-4f1b-7a01-9c3d-5e7a10000006',
    );
    expect(sent).toEqual([]);
});

test('who manages the knowledge base approves or rejects a waiting answer', async () => {
    permissions = ['knowledge.answer', 'knowledge.manage', 'knowledge.read'];
    questions = [
        question('q1', 'Do you wrap gifts?', { answer: waiting('u2') }),
    ];
    mockParams = { show: 'waiting' };
    await openFirst();
    expect(await screen.findByTestId('answer-reject')).toBeTruthy();
    expect(screen.queryByTestId('answer-withdraw')).toBeNull();
    await tapInSheet(screen.getByTestId('answer-check'));
    await tapInSheet(await screen.findByTestId('answer-add'));
    await waitFor(() => expect(changes()).toHaveLength(1));
    expect(changes()[0]).toMatchObject({
        path: '/knowledge/answers/a1/approve',
        body: { answer: 'Yes, for free.' },
    });
});

test('a colleague’s waiting answer is read only for who cannot approve it', async () => {
    questions = [
        question('q1', 'Do you wrap gifts?', { answer: waiting('u2') }),
    ];
    await openFirst();
    expect(screen.getByText('Yes, for free.')).toBeTruthy();
    for (const id of ['answer-text', 'answer-check', 'answer-reject'])
        expect(screen.queryByTestId(id)).toBeNull();
});
