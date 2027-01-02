import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Alert, AppState, type AppStateStatus } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import { approvalFacts } from '@/features/assistant/facts';
import { categoryLabel, kindLabel } from '@/features/notifications/model';
import { Greeting, lastActiveKey } from '@/features/routines/greeting';
import {
    addedPart,
    creditsText,
    daysLabel,
    firstName,
    greetingLines,
    parseTime,
    runText,
    wasAway,
    type Run,
} from '@/features/routines/logic';
import { PersonalScreen } from '@/features/routines/personal-screen';
import { RoutinesScreen } from '@/features/routines/routines-screen';
import { SuggestionsScreen } from '@/features/routines/suggestions-screen';
import { I18nProvider } from '@/i18n/i18n';
import { dictionaries } from '@/i18n/messages';
import { createTranslator } from '@/i18n/translate';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui/kit';
import { WorkspaceProvider } from '@/workspace/workspaces';

const mockPush = jest.fn();
let mockPath = '/inbox';
jest.mock('expo-router', () => ({
    usePathname: () => mockPath,
    useRouter: () => ({ push: mockPush }),
    Stack: { Screen: () => null },
}));
jest.mock('@/features/inbox/media', () => ({ downloadAndShare: jest.fn() }));

const t = createTranslator(dictionaries.en, 'en');
const WS = 'app.messora.tech~t1';
const ID = '019a8c2e-0000-7000-8000-000000000001';

/** Presses inside a native sheet: its host takes no touches in tests. */
const tap = (el: { props: { onClick?: (e: object) => void } }) =>
    act(async () => el.props.onClick?.({ nativeEvent: {} }));

const run = (more: object = {}): Run => ({
    id: ID,
    routine_id: 'r1',
    kind: 'summary',
    title: '',
    status: 'done',
    due_at: '2027-01-04T07:00:00Z',
    credits: 2.5,
    waits_for_approval: false,
    ...more,
});
const summary = {
    from: '2027-01-03T07:00:00Z',
    to: '2027-01-04T07:00:00Z',
    items: [
        { key: 'waiting', count: 3, link: '/inbox?waiting=1' },
        {
            key: 'handovers',
            count: 2,
            link: '/inbox?ai=waiting_human',
        },
        { key: 'from_the_future', count: 9, link: '/moon' },
    ],
    reasons: [{ reason: 'no_answer', count: 2 }],
    questions: [{ question: 'Is there a warranty?', asked: 2 }],
    comment: 'Look at the waiting customers first.',
};
const routine = (more: object = {}) => ({
    id: 'r1',
    kind: 'summary',
    title: '',
    instructions: '',
    days: ['mon', 'tue', 'wed', 'thu', 'fri'],
    time: '10:00',
    timezone: 'Europe/Istanbul',
    status: 'active',
    next_run_at: '2027-01-05T07:00:00Z',
    created_at: '2027-01-01T07:00:00Z',
    ...more,
});
const suggestion = {
    id: 's1',
    profile_id: 'p1',
    profile_name: 'Support',
    question: 'Can I pay in instalments?',
    asked: 2,
    addition: 'We offer 3 instalments.',
    status: 'open',
    current_text: 'Be polite.',
    new_text: 'Be polite.\n\nWe offer 3 instalments.',
    sources: [
        {
            conversation_id: 'c1',
            question: 'Can I pay in instalments?',
            asked_at: '2027-01-03T07:00:00Z',
        },
    ],
    can_undo: false,
    created_at: '2027-01-04T07:00:00Z',
};

type Call = { method: string; path: string; body: unknown };
let sent: Call[] = [];
/** Answers by "METHOD /path": data, or a refusal. */
let answers: Record<string, unknown> = {};
const refuse = (status: number, code: string) => ({ refuse: status, code });
const did = (what: string) =>
    sent.filter((c) => `${c.method} ${c.path}` === what);

function mockApi() {
    sent = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const path = new URL(req.url).pathname.replace('/api/v1', '');
        const text = req.method === 'GET' ? '' : await req.text();
        sent.push({
            method: req.method,
            path,
            body: text ? JSON.parse(text) : null,
        });
        const a = answers[`${req.method} ${path}`] as
            { refuse?: number; code?: string } | undefined;
        const meta = { request_id: 'r' };
        const json = (body: unknown, status: number) =>
            new Response(JSON.stringify(body), {
                status,
                headers: { 'Content-Type': 'application/json' },
            });
        if (a === undefined || a.refuse) {
            const code = a?.code ?? 'NOT_FOUND';
            return json(
                { error: { code, message: code, details: [] }, meta },
                a?.refuse ?? 404,
            );
        }
        if (a === GONE) return new Response(null, { status: 204 });
        return json({ data: a, meta }, 200);
    });
}
const GONE = {};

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
    mockPush.mockClear();
    await AsyncStorage.clear();
    answers = {
        'GET /me': {
            permissions: ['ai.manage'],
            user: { id: 'me', timezone: 'Europe/Istanbul' },
        },
        'GET /assistant/routines/options': {
            timezone: 'Europe/Istanbul',
            kinds: [
                { kind: 'summary', credits_per_run: 2, measured: false },
                { kind: 'task', credits_per_run: null, measured: false },
            ],
        },
        'GET /assistant/routines': [],
    };
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mockApi();
});
afterEach(() => jest.restoreAllMocks());

describe('the words', () => {
    test('days, times and credits', () => {
        expect(daysLabel(t, ['fri', 'mon'], 'en')).toBe('Mon, Fri');
        expect(daysLabel(t, ['mon', 'tue', 'wed', 'thu', 'fri'], 'en')).toBe(
            'Weekdays',
        );
        expect(
            daysLabel(
                t,
                ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
                'en',
            ),
        ).toBe('Every day');
        expect(['9:05', '09.05', '23:59', ' 10:00 '].map(parseTime)).toEqual([
            '09:05',
            '09:05',
            '23:59',
            '10:00',
        ]);
        expect(['24:00', '9', '9:5', 'ten'].map(parseTime)).toEqual(
            Array(4).fill(null),
        );
        expect(creditsText(t, 2, 5, 'en')).toBe(
            'Uses about 2 Ora credits each time, about 43 a month.',
        );
        expect(creditsText(t, null, 5, 'en')).toMatch(/not known/);
    });

    test('how a run went', () => {
        expect(runText(t, run())).toBe('Done');
        expect(runText(t, run({ waits_for_approval: true }))).toBe(
            'Done. A change waits for your approval',
        );
        expect(
            runText(
                t,
                run({ status: 'skipped', error_code: 'AI_CREDITS_LOW' }),
            ),
        ).toMatch(/^Skipped. Ora credits are low/);
        expect(
            runText(t, run({ status: 'failed', error_code: 'NEW_ONE' })),
        ).toBe('Failed. It did not work this time.');
        // A summary without a comment is still a summary.
        expect(runText(t, run({ error_code: 'NO_COMMENT' }))).toBe('Done');
    });

    test('what a suggestion adds', () => {
        expect(addedPart('Be polite.\n', 'Be polite.\n\nNew.')).toEqual({
            kept: 'Be polite.',
            added: 'New.',
        });
        expect(addedPart('', 'New.')).toEqual({ kept: '', added: 'New.' });
        expect(addedPart('Be polite.', 'Be kind.').kept).toBe('');
    });

    test('the greeting: half an hour, only what this version knows', () => {
        expect(wasAway(null, 1e9)).toBe(false);
        expect(wasAway(0, 30 * 60_000 - 1)).toBe(false);
        expect(wasAway(0, 30 * 60_000)).toBe(true);
        expect(
            greetingLines(t, [
                { kind: 'question', count: 2, link: `/assistant?question=x` },
                {
                    kind: 'approval',
                    count: 1,
                    link: `/assistant?chat=${ID}`,
                },
                { kind: 'birthday', count: 1, link: '/moon' },
            ]),
        ).toEqual([
            {
                kind: 'question',
                title: '2 colleagues’ questions wait for you',
                note: '',
                person: undefined,
                campaign: false,
                href: '/assistant',
                count: 2,
            },
            {
                kind: 'approval',
                title: '1 change waits for your approval',
                note: '',
                person: undefined,
                campaign: false,
                href: `/assistant/${ID}`,
                count: 1,
            },
        ]);
    });

    test('a newer server says who asked and what waits', () => {
        const lines = greetingLines(t, [
            {
                kind: 'question',
                count: 2,
                link: '/assistant?question=x',
                person: 'Sam Sample',
                text: 'When do we meet?',
            },
            {
                kind: 'approval',
                count: 1,
                link: `/assistant?chat=${ID}`,
                tool: 'schedule_campaign',
                text: 'New Year',
                people: 128,
            },
        ]);
        expect(lines.map((l) => [l.title, l.note, l.campaign])).toEqual([
            [
                'Sam Sample asked you',
                'When do we meet? · 1 more question',
                false,
            ],
            [
                'A campaign is waiting for your approval',
                'New Year · 128 people',
                true,
            ],
        ]);
        expect(lines[0]!.person).toBe('Sam Sample');
        expect(firstName(' Sam  Sample ')).toBe('Sam');
        expect(firstName(undefined)).toBe('');
    });

    test('the approval card and the notifications name everything', () => {
        const facts = approvalFacts(
            {
                t,
                date: (x) => x,
                step: (x) => x,
                trigger: (x) => x,
                credits: { per_run: 2, per_month: 43.45 },
            },
            'create_routine',
            {
                kind: 'summary',
                days: ['mon', 'fri'],
                time: '10:00',
                timezone: 'Europe/Istanbul',
            },
        );
        expect(facts).toEqual([
            {
                label: 'Ora credits',
                value: 'About 2 each time, about 43 a month',
            },
            { label: 'Type', value: 'Summary of the night' },
            { label: 'Days', value: 'Monday, Friday' },
            { label: 'Time', value: '10:00' },
            { label: 'Time zone', value: 'Europe/Istanbul' },
        ]);
        for (const locale of ['tr', 'en', 'de', 'fr', 'es', 'it'] as const) {
            const tr = createTranslator(dictionaries[locale], locale);
            for (const k of ['summary', 'result', 'suggestions', 'problem'])
                expect(kindLabel(tr, `routine.${k}`)).not.toMatch(/routine\./);
            expect(categoryLabel(tr, 'routines')).toMatch(/Ora/);
        }
    });
});

describe('Ora’s own work', () => {
    test('a summary is added with its days, time and credits', async () => {
        answers['POST /assistant/routines'] = routine();
        await render(wrap(<RoutinesScreen />));
        await fireEvent.press(await screen.findByTestId('routine-add-summary'));
        expect(
            (await screen.findByTestId('routine-credits')).props.children,
        ).toMatch(/about 43 a month/);
        await tap(screen.getByTestId('routine-day-fri'));
        await act(async () =>
            fireEvent.changeText(screen.getByTestId('routine-time'), '7.30'),
        );
        await tap(screen.getByTestId('routine-save'));
        await waitFor(() =>
            expect(did('POST /assistant/routines')[0]?.body).toEqual({
                kind: 'summary',
                days: ['mon', 'tue', 'wed', 'thu'],
                time: '07:30',
                timezone: 'Europe/Istanbul',
            }),
        );
    });

    test('a ready job opens filled in; a file needs the export right', async () => {
        answers['GET /assistant/info'] = {
            available: true,
            tools: ['contacts', 'templates'].map((category) => ({
                name: category,
                title: category,
                category,
                write: false,
            })),
        };
        await render(wrap(<RoutinesScreen />));
        await fireEvent.press(
            await screen.findByTestId('routine-add-templates'),
        );
        expect(screen.queryByTestId('routine-add-newContacts')).toBeNull();
        expect(screen.queryByTestId('routine-add-campaigns')).toBeNull();
        expect(
            (await screen.findByTestId('routine-instructions')).props.value ??
                screen.getByDisplayValue(/Summarise our message templates/),
        ).toBeTruthy();
    });

    test('what is asked for on the screen goes to the editor', async () => {
        await render(wrap(<RoutinesScreen />));
        await fireEvent.changeText(
            await screen.findByTestId('routine-ask'),
            'Tell me who waits',
        );
        await fireEvent.press(screen.getByTestId('routine-add-task'));
        expect(
            await screen.findByDisplayValue('Tell me who waits'),
        ).toBeTruthy();
    });

    test('the switch pauses one; a waiting approval opens its chat', async () => {
        answers['GET /assistant/routines'] = [
            routine({
                last_run: run({ waits_for_approval: true, thread_id: 't9' }),
            }),
        ];
        answers['PATCH /assistant/routines/r1'] = routine();
        await render(wrap(<RoutinesScreen />));
        await act(async () =>
            fireEvent(
                await screen.findByTestId('routine-switch-r1'),
                'valueChange',
                false,
            ),
        );
        await waitFor(() =>
            expect(did('PATCH /assistant/routines/r1')[0]?.body).toEqual({
                active: false,
            }),
        );
        await fireEvent.press(screen.getByTestId('routine-waiting-r1'));
        expect(mockPush).toHaveBeenCalledWith('/assistant/t9');
    });

    test('a kind the role does not allow, or that is there, is not offered', async () => {
        answers['GET /assistant/routines'] = [routine()];
        await render(wrap(<RoutinesScreen />));
        await screen.findByTestId('routine-add-task');
        expect(screen.queryByTestId('routine-add-summary')).toBeNull();
        expect(screen.queryByTestId('routine-add-suggestions')).toBeNull();
    });

    test('one is run, paused and deleted; a refusal is told', async () => {
        answers['GET /assistant/routines'] = [routine()];
        answers['GET /assistant/routines/r1/runs'] = [
            run({ status: 'missed' }),
        ];
        answers['POST /assistant/routines/r1/runs'] = refuse(
            409,
            'ROUTINE_RUNNING',
        );
        answers['PATCH /assistant/routines/r1'] = routine();
        answers['DELETE /assistant/routines/r1'] = GONE;
        await render(wrap(<RoutinesScreen />));
        await fireEvent.press(await screen.findByTestId('routine-r1'));
        await screen.findByText('Missed');
        await tap(screen.getByTestId('routine-run-now'));
        await screen.findByText('This is running already.');
        await tap(screen.getByTestId('routine-toggle'));
        await waitFor(() =>
            expect(did('PATCH /assistant/routines/r1')[0]?.body).toEqual({
                active: false,
            }),
        );
        const alert = jest.spyOn(Alert, 'alert').mockReturnValue();
        await tap(screen.getByTestId('routine-remove'));
        expect(did('DELETE /assistant/routines/r1')).toHaveLength(0);
        await act(async () => alert.mock.calls[0]![2]![1]!.onPress!());
        await waitFor(() =>
            expect(did('DELETE /assistant/routines/r1')).toHaveLength(1),
        );
    });

    test('a stopped one says why', async () => {
        answers['GET /assistant/routines'] = [
            routine({
                status: 'stopped',
                stop_reason: 'failing',
                next_run_at: null,
            }),
        ];
        await render(wrap(<RoutinesScreen />));
        await screen.findByText(/It stopped after failing three times/);
    });

    test('a notification opens its run; figures lead to their lists', async () => {
        answers[`GET /assistant/routine-runs/${ID}`] = run({ summary });
        await render(wrap(<RoutinesScreen runId={ID} />));
        await screen.findByLabelText(/^Waiting for an answer: 3/);
        await screen.findByText('Look at the waiting customers first.');
        await screen.findByText('Is there a warranty?');
        expect(screen.queryByText(/from_the_future|: 9/)).toBeNull();
        await tap(screen.getByTestId('figure-handovers'));
        expect(mockPush).toHaveBeenCalledWith('/inbox?filter=waitingHuman');
    });

    test('a run that is gone says so', async () => {
        await render(wrap(<RoutinesScreen runId={ID} />));
        await screen.findByText('This run is no longer there.');
    });
});

describe('the memory and the greeting are the member’s own', () => {
    const personal = (more: object = {}) => ({
        memory: false,
        greeting: false,
        memories: [],
        ...more,
    });

    test('off until switched on', async () => {
        answers['GET /assistant/personal'] = personal();
        answers['PUT /assistant/personal'] = personal({ memory: true });
        await render(wrap(<PersonalScreen />));
        const memory = await screen.findByTestId('ora-memory');
        expect(memory.props.isOn).toBe(false);
        expect(screen.queryByTestId('memory-add')).toBeNull();
        await act(async () => fireEvent(memory, 'valueChange', true));
        await waitFor(() =>
            expect(did('PUT /assistant/personal')[0]?.body).toEqual({
                memory: true,
            }),
        );
    });

    test('a memory is corrected; a sensitive one is refused in words', async () => {
        answers['GET /assistant/personal'] = personal({
            memory: true,
            memories: [
                {
                    id: 'm1',
                    text: 'Answer briefly',
                    updated_at: '2027-01-01T00:00:00Z',
                },
            ],
        });
        answers['PATCH /assistant/memories/m1'] = refuse(
            422,
            'MEMORY_SENSITIVE',
        );
        answers['DELETE /assistant/memories/m1'] = GONE;
        await render(wrap(<PersonalScreen />));
        await fireEvent.press(await screen.findByTestId('memory-m1'));
        await act(async () =>
            fireEvent.changeText(
                await screen.findByTestId('memory-text'),
                'My password is blue',
            ),
        );
        await tap(screen.getByTestId('memory-save'));
        await screen.findByText(/This is not kept/);
        await tap(screen.getByTestId('memory-delete'));
        await waitFor(() =>
            expect(did('DELETE /assistant/memories/m1')).toHaveLength(1),
        );
    });
});

describe('suggestions for the AI profiles', () => {
    const open = async () => {
        await render(wrap(<SuggestionsScreen />));
        await fireEvent.press(await screen.findByTestId('suggestion-s1'));
        await screen.findByTestId('suggestion');
    };

    test('both texts show, and applying sends the ones compared', async () => {
        answers['GET /ai/profile-suggestions'] = [suggestion];
        answers['POST /ai/profile-suggestions/s1/apply'] = suggestion;
        await open();
        expect(screen.getByTestId('suggestion-current').props.children).toBe(
            'Be polite.',
        );
        expect(screen.getByTestId('suggestion-added').props.children).toBe(
            'We offer 3 instalments.',
        );
        expect(sent.some((c) => c.method === 'POST')).toBe(false);
        await tap(screen.getByTestId('suggestion-apply'));
        await waitFor(() =>
            expect(
                did('POST /ai/profile-suggestions/s1/apply')[0]?.body,
            ).toEqual({
                current_text: suggestion.current_text,
                new_text: suggestion.new_text,
            }),
        );
    });

    test('a profile that changed meanwhile is read again', async () => {
        answers['GET /ai/profile-suggestions'] = [suggestion];
        answers['POST /ai/profile-suggestions/s1/apply'] = refuse(
            409,
            'AI_PROFILE_CHANGED',
        );
        await open();
        answers['GET /ai/profile-suggestions'] = [
            {
                ...suggestion,
                current_text: 'Be brief.',
                new_text: 'Be brief.\n\nWe offer 3 instalments.',
            },
        ];
        await tap(screen.getByTestId('suggestion-apply'));
        await screen.findByText(/changed meanwhile/);
        await waitFor(() =>
            expect(
                screen.getByTestId('suggestion-current').props.children,
            ).toBe('Be brief.'),
        );
    });

    test('an applied one is taken back, its conversation opens', async () => {
        answers['GET /ai/profile-suggestions'] = [
            { ...suggestion, status: 'applied', can_undo: true },
        ];
        answers['POST /ai/profile-suggestions/s1/undo'] = suggestion;
        await open();
        expect(screen.queryByTestId('suggestion-apply')).toBeNull();
        await tap(screen.getByTestId('suggestion-undo'));
        await waitFor(() =>
            expect(did('POST /ai/profile-suggestions/s1/undo')).toHaveLength(1),
        );
        await fireEvent.press(screen.getByTestId('suggestion-s1'));
        await tap(await screen.findByTestId('source-c1'));
        expect(mockPush).toHaveBeenCalledWith('/inbox/c1');
    });
});

describe('the greeting', () => {
    let change: (s: AppStateStatus) => void = () => undefined;
    const away = (minutes: number) =>
        AsyncStorage.setItem(
            lastActiveKey(WS),
            String(Date.now() - minutes * 60_000),
        );
    beforeEach(() => {
        AppState.currentState = 'active';
        jest.spyOn(AppState, 'addEventListener').mockImplementation(
            (_type, fn) => {
                change = fn as typeof change;
                return { remove: jest.fn() } as never;
            },
        );
        answers['POST /assistant/greeting'] = {
            items: [
                { kind: 'approval', count: 1, link: `/assistant?chat=${ID}` },
                { kind: 'birthday', count: 1, link: '/moon' },
            ],
        };
        answers['PUT /assistant/personal'] = {
            memory: false,
            greeting: false,
            memories: [],
        };
    });
    const asked = () => did('POST /assistant/greeting').length;
    const settle = () => act(async () => new Promise((r) => setTimeout(r, 30)));

    test('comes after half an hour, once, and leads to the chat', async () => {
        await away(31);
        await render(wrap(<Greeting />));
        await screen.findByText('1 change waits for your approval');
        expect(screen.queryByTestId('greeting-birthday')).toBeNull();
        await fireEvent.press(screen.getByTestId('greeting-approval'));
        expect(mockPush).toHaveBeenCalledWith(`/assistant/${ID}`);
        expect(screen.queryByTestId('greeting')).toBeNull();
        await act(async () => change('background'));
        await act(async () => change('active'));
        await settle();
        expect(asked()).toBe(1);
    });

    test('a short break, a first start and a chat stay quiet', async () => {
        await render(wrap(<Greeting />));
        await settle();
        await away(29);
        await act(async () => change('inactive'));
        await away(29);
        await act(async () => change('active'));
        await settle();
        expect(asked()).toBe(0);
        // Back after an hour, in a conversation: the card waits.
        mockPath = `/inbox/${ID}`;
        await act(async () => change('background'));
        await away(60);
        await act(async () => change('active'));
        await waitFor(() => expect(asked()).toBe(1));
        await settle();
        expect(screen.queryByTestId('greeting')).toBeNull();
    });

    test('an older server says nothing', async () => {
        delete answers['POST /assistant/greeting'];
        await away(60);
        await render(wrap(<Greeting />));
        await waitFor(() => expect(asked()).toBe(1));
        await settle();
        expect(screen.queryByTestId('greeting')).toBeNull();
    });

    test('can be switched off on the card', async () => {
        await away(60);
        await render(wrap(<Greeting />));
        await fireEvent.press(await screen.findByTestId('greeting-off'));
        await waitFor(() =>
            expect(did('PUT /assistant/personal')[0]?.body).toEqual({
                greeting: false,
            }),
        );
        expect(screen.queryByTestId('greeting')).toBeNull();
    });
});
