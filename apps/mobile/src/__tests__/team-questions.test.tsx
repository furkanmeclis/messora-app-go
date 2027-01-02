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
import {
    phaseOf,
    timeLeft,
    shareLeft,
    timeTone,
    type TeamQuestion,
} from '@/features/team-questions/logic';
import { TeamQuestions } from '@/features/team-questions/team-questions';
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
        mockEmit = (e) => fn('inbox:all', e);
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
const inMinutes = (n: number) =>
    new Date(Date.now() + n * 60_000).toISOString();

const question = (more: object = {}) => ({
    id: 'q1',
    conversation_id: 'c1',
    status: 'open',
    reason: 'no_answer',
    question: 'How long is the delivery?',
    suggestion: '',
    suggestion_sources: [],
    contact_name: 'Ada Example',
    profile_name: 'Support',
    messages: [
        {
            id: 'm1',
            from_customer: true,
            text: 'When does it arrive?',
            at: inMinutes(0),
        },
    ],
    last_message_id: 'm1',
    knowledge_question_id: null,
    claimed_by: null,
    claim_until: null,
    release_at: null,
    extended: false,
    answered_by: null,
    expires_at: inMinutes(10),
    created_at: inMinutes(0),
    closed_at: null,
    server_time: inMinutes(0),
    ...more,
});
const mine = {
    status: 'claimed',
    claimed_by: { id: 'me', name: 'Me' },
    claim_until: inMinutes(5),
    release_at: inMinutes(7),
};

type Question = ReturnType<typeof question>;
let list: Question[] | null = [];
let settled: Question = question();
let same: object[] = [];
let warnings: string[] = [];
let sent: { path: string; body: unknown }[] = [];

function mockApi() {
    sent = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const path = new URL(req.url).pathname.replace('/api/v1', '');
        const meta = { request_id: 'r' };
        const refuse = (status: number, code: string) =>
            json({ error: { code, message: code, details: [] }, meta }, status);
        if (path === '/me')
            return json({
                data: {
                    permissions: ['conversations.reply'],
                    user: { id: 'me' },
                },
                meta,
            });
        if (req.method === 'GET') {
            if (list === null) return refuse(404, 'NOT_FOUND');
            if (path === '/team-questions') return json({ data: list, meta });
            if (path.endsWith('/same')) return json({ data: same, meta });
            return json({ data: settled, meta });
        }
        const body = (await req.json().catch(() => null)) as Record<
            string,
            unknown
        > | null;
        sent.push({ path, body });
        const q = list?.[0];
        if (path.endsWith('/claim')) {
            Object.assign(q!, mine);
            return json({ data: q, meta });
        }
        if (path.endsWith('/answer')) {
            if (body?.seen_message_id !== q!.last_message_id)
                return refuse(409, 'CUSTOMER_WROTE_AGAIN');
            list = [];
            return json({ data: { ...q, status: 'answered' }, meta });
        }
        if (path.endsWith('/same'))
            return json({
                data: [
                    { conversation_id: 'c2', sent: true, reason: '' },
                    {
                        conversation_id: 'c3',
                        sent: false,
                        reason: 'wrote_again',
                    },
                ],
                meta,
            });
        if (path.endsWith('/check'))
            return json({
                data: {
                    ...body,
                    warnings,
                    needs_approval: true,
                    source_id: null,
                    list_name: 'Frequent questions',
                    unused_by: [],
                },
                meta,
            });
        return json({ data: q ?? {}, meta });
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
    same = [];
    warnings = [];
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mockApi();
});
afterEach(() => jest.restoreAllMocks());

const openCard = async () => {
    await render(wrap(<TeamQuestions />));
    await fireEvent.press(await screen.findByTestId('team-questions-pill'));
    await screen.findByTestId('team-question');
};
const paths = () => sent.map((x) => x.path);

test('a question is taken, answered and does not open by itself', async () => {
    await render(wrap(<TeamQuestions />));
    await screen.findByTestId('team-questions-pill');
    expect(screen.queryByTestId('team-question')).toBeNull();
    await fireEvent.press(screen.getByTestId('team-questions-pill'));
    expect(await screen.findByText(/When does it arrive/)).toBeTruthy();
    expect(screen.queryByTestId('team-question-answer')).toBeNull();
    await tapInSheet(screen.getByTestId('team-question-claim'));
    await fireEvent.changeText(
        await screen.findByTestId('team-question-answer'),
        'Three days.',
    );
    await tapInSheet(screen.getByTestId('team-question-send'));
    await waitFor(() =>
        expect(sent.at(-1)).toEqual({
            path: '/team-questions/q1/answer',
            body: { text: 'Three days.', seen_message_id: 'm1' },
        }),
    );
    // Nobody else asked and nothing is to be kept: it is over.
    await waitFor(() =>
        expect(screen.queryByTestId('team-question')).toBeNull(),
    );
    expect(screen.queryByTestId('team-questions-pill')).toBeNull();
});

test('the draft stays when the customer writes again', async () => {
    await openCard();
    await tapInSheet(screen.getByTestId('team-question-claim'));
    await fireEvent.changeText(
        await screen.findByTestId('team-question-answer'),
        'Three days.',
    );
    list = [question({ ...mine, last_message_id: 'm2' })];
    await act(async () => mockEmit({ type: 'message.created' }));
    expect(await screen.findByTestId('team-question-wrote-again')).toBeTruthy();
    expect(screen.getByTestId('team-question-answer').props.value).toBe(
        'Three days.',
    );
    expect(screen.getByText('Send anyway')).toBeTruthy();
});

test('others who asked the same are chosen one by one, then the knowledge base', async () => {
    list = [question({ ...mine, knowledge_question_id: 'k1' })];
    same = ['c2', 'c3'].map((id) => ({
        conversation_id: id,
        contact_name: `Customer ${id}`,
        words: `When, ${id}?`,
        last_message_id: `m-${id}`,
        asked_at: inMinutes(0),
    }));
    warnings = ['price'];
    await openCard();
    await fireEvent.changeText(
        screen.getByTestId('team-question-answer'),
        'It costs $5.',
    );
    await tapInSheet(screen.getByTestId('team-question-send'));
    await screen.findByTestId('team-question-same');
    expect(screen.getByText('“When, c2?”')).toBeTruthy();
    expect(screen.getByText('Send to 0')).toBeTruthy();
    await tapInSheet(screen.getByTestId('same-c2'));
    await tapInSheet(screen.getByTestId('same-c3'));
    await tapInSheet(screen.getByTestId('same-send'));
    expect(await screen.findByText('1 sent, 1 not sent')).toBeTruthy();
    expect(screen.getByText('the customer wrote again')).toBeTruthy();
    await tapInSheet(screen.getByTestId('same-done'));
    await screen.findByTestId('team-question-save');
    await tapInSheet(screen.getByTestId('save-add'));
    // The price is read before anything is added.
    await screen.findByTestId('save-warning');
    expect(paths()).not.toContain('/knowledge/questions/k1/answers');
    await tapInSheet(screen.getByTestId('save-add'));
    await waitFor(() =>
        expect(paths()).toContain('/knowledge/questions/k1/answers'),
    );
});

test('a colleague’s question cannot be answered, and who settled it is said', async () => {
    list = [question({ ...mine, claimed_by: { id: 'other', name: 'Deniz' } })];
    await openCard();
    expect(screen.getByText('Deniz is on it.')).toBeTruthy();
    expect(screen.queryByTestId('team-question-send')).toBeNull();
    settled = question({
        status: 'answered',
        answered_by: { id: 'other', name: 'Deniz' },
    });
    list = [];
    await act(async () => mockEmit({ type: 'team_question.updated' }));
    expect(await screen.findByText('Settled with Deniz.')).toBeTruthy();
});

test('an older server without questions shows nothing', async () => {
    list = null;
    await render(wrap(<TeamQuestions />));
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    await act(async () => undefined);
    expect(screen.queryByTestId('team-questions-pill')).toBeNull();
});

test('the claim’s times', () => {
    const q = question(mine) as never;
    const now = Date.now();
    expect(phaseOf(q, 'me', now)).toBe('mine');
    expect(phaseOf(q, 'me', now + 6 * 60_000)).toBe('still');
    expect(phaseOf(q, 'you', now + 6 * 60_000)).toBe('colleague');
    expect(phaseOf(q, 'me', now + 8 * 60_000)).toBe('open');
    expect(timeLeft(new Date(now + 65_000).toISOString(), now)).toBe('1:05');
});

test('the clock turns red in the last minute and its line gets shorter', () => {
    const at = Date.parse('2027-01-04T10:00:00Z');
    const q = question({
        created_at: '2027-01-04T09:55:00Z',
        expires_at: '2027-01-04T10:05:00Z',
    }) as TeamQuestion;
    expect(timeTone(q, at)).toBe('success');
    expect(shareLeft(q, at)).toBe(0.5);
    expect(timeTone(q, at + 4.5 * 60_000)).toBe('danger');
    expect(shareLeft(q, at + 20 * 60_000)).toBe(0);
});
