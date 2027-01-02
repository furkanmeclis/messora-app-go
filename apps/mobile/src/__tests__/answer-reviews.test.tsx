import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Alert, Share, type AlertButton } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import More from '@/app/(app)/(tabs)/(more)/more';
import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import { AnswerReviewsScreen } from '@/features/answer-reviews/answer-reviews-screen';
import { shown, type ReviewState } from '@/features/answer-reviews/logic';
import { I18nProvider } from '@/i18n/i18n';
import de from '@/i18n/messages/de/answer-reviews';
import en from '@/i18n/messages/en/answer-reviews';
import es from '@/i18n/messages/es/answer-reviews';
import fr from '@/i18n/messages/fr/answer-reviews';
import it_ from '@/i18n/messages/it/answer-reviews';
import tr from '@/i18n/messages/tr/answer-reviews';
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

/** A tap inside a native sheet (its test host takes no touches). */
const tapInSheet = (el: { props: { onClick?: (e: object) => void } }) =>
    act(async () => el.props.onClick?.({ nativeEvent: {} }));

const WS = 'app.messora.tech~t1';
const CONV = '019a8c2e-4f1b-7a01-9c3d-5e7a10000006';

const json = (body: unknown, status = 200) =>
    new Response(status === 204 ? null : JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

const off: ReviewState = {
    available: false,
    needs_permit: false,
    enabled: false,
    managers: false,
    can_change: false,
    can_decide: false,
    retention_days: 90,
    reviews: 0,
    unseen: 0,
    objections: 0,
};
const on: ReviewState = {
    ...off,
    available: true,
    enabled: true,
    enabled_at: '2026-12-01T08:00:00Z',
    reviews: 1,
    unseen: 1,
};

const review = (more: object = {}) => ({
    id: 'r1',
    status: 'open',
    answer: 'We ship tomorrow.',
    answered_at: '2026-12-20T08:00:00Z',
    conversation: { id: CONV, customer: 'Sample Customer' },
    customer_hidden: false,
    topic: 'delivery',
    helped: 'partly',
    helped_reason: 'The delivery price is missing.',
    tone: 'fits',
    tone_reason: 'Clear and polite.',
    facts: 'unknown',
    facts_reason: '',
    facts_sources: [],
    suggestion: 'Name the price.',
    objection: '',
    decision_note: '',
    created_at: '2026-12-20T09:00:00Z',
    ...more,
});

let state: ReviewState | null = off;
let mine: object[] = [];
let objections: object[] = [];
let topics: object[] = [];
let sent: { method: string; path: string; body: unknown }[] = [];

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
        if (req.method === 'GET') {
            if (path === '/answer-reviews/state')
                return state
                    ? json({ data: state, meta })
                    : json({ error: { code: 'NOT_FOUND', message: '' } }, 404);
            const data = {
                '/answer-reviews': mine,
                '/answer-reviews/export': mine,
                '/answer-reviews/objections': objections,
                '/answer-reviews/topics': topics,
            }[path];
            return json({ data: data ?? [], meta });
        }
        const body = await req.json().catch(() => null);
        sent.push({ method: req.method, path, body });
        if (path === '/answer-reviews/settings') {
            state = { ...on, can_change: true, ...(body as object) };
            return json({ data: state, meta });
        }
        if (path.endsWith('/objection'))
            return json({ data: review({ status: 'objected' }), meta });
        return json(null, 204);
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
    state = off;
    mine = [];
    objections = [];
    topics = [];
    mockPush.mockClear();
    mockApi();
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
});

afterEach(() => jest.restoreAllMocks());

it('is in the menu only when there is something to see', () => {
    expect(shown(null)).toBe(false);
    expect(shown(off)).toBe(false);
    expect(shown({ ...off, available: true })).toBe(false);
    expect(shown({ ...off, available: true, can_change: true })).toBe(true);
    expect(shown({ ...off, needs_permit: true, can_change: true })).toBe(false);
    expect(shown({ ...off, reviews: 1 })).toBe(true);
    expect(shown({ ...off, objections: 1 })).toBe(true);
    expect(shown(on)).toBe(true);
});

it.each([
    ['off', off, false],
    ['an older server', null, false],
    ['on', on, true],
])('More: %s', async (_name, s, there) => {
    state = s;
    await render(wrap(<More />));
    await screen.findByTestId('more-settings');
    if (there) {
        await fireEvent.press(await screen.findByTestId('more-answer-reviews'));
        expect(mockPush).toHaveBeenCalledWith('/answer-reviews');
    } else {
        await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
        await act(async () => {});
        expect(screen.queryByTestId('more-answer-reviews')).toBeNull();
    }
});

it('says that nothing is reviewed, and what it would be', async () => {
    await render(wrap(<AnswerReviewsScreen />));
    expect(await screen.findByText(en.off)).toBeTruthy();
    expect(screen.getByText(en.about.never)).toBeTruthy();
    expect(screen.queryByTestId('answer-reviews-switches')).toBeNull();
    expect(screen.queryByTestId('answer-reviews-topics')).toBeNull();
    expect(screen.queryByTestId('answer-reviews-objections')).toBeNull();
});

it('shows the member their own reviews and notes them as read', async () => {
    state = on;
    mine = [review()];
    const share = jest.spyOn(Share, 'share').mockResolvedValue({
        action: 'sharedAction',
        activityType: undefined,
    });
    await render(wrap(<AnswerReviewsScreen />));
    expect(
        await screen.findByText('The delivery price is missing.'),
    ).toBeTruthy();
    expect(screen.getByText(en.facts.none)).toBeTruthy();
    expect(screen.getByTestId('answer-review-new')).toBeTruthy();
    expect(screen.queryByTestId('answer-reviews-topics')).toBeNull();
    expect(screen.queryByTestId('answer-reviews-objections')).toBeNull();
    await waitFor(() =>
        expect(sent).toEqual([
            {
                method: 'POST',
                path: '/answer-reviews/seen',
                body: { ids: ['r1'] },
            },
        ]),
    );
    await fireEvent.press(screen.getByTestId('answer-review-open'));
    expect(mockPush).toHaveBeenCalledWith(`/inbox/${CONV}`);
    await fireEvent.press(screen.getByTestId('answer-reviews-share'));
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect((share.mock.calls[0]![0] as { message: string }).message).toContain(
        'We ship tomorrow.',
    );
});

it('sends an objection with its reason', async () => {
    state = on;
    mine = [review({ seen_at: '2026-12-20T10:00:00Z' })];
    await render(wrap(<AnswerReviewsScreen />));
    await fireEvent.press(await screen.findByTestId('answer-review-object'));
    await tapInSheet(await screen.findByTestId('answer-review-send'));
    expect(sent).toEqual([]);
    await fireEvent.changeText(
        screen.getByTestId('answer-review-reason'),
        ' I said it on the phone. ',
    );
    await tapInSheet(screen.getByTestId('answer-review-send'));
    await waitFor(() =>
        expect(sent).toEqual([
            {
                method: 'POST',
                path: '/answer-reviews/r1/objection',
                body: { reason: 'I said it on the phone.' },
            },
        ]),
    );
});

it('lets a person decide an objection', async () => {
    state = { ...on, can_decide: true, objections: 1 };
    mockParams = { view: 'objections' };
    objections = [review({ status: 'objected', objection: 'Not asked.' })];
    await render(wrap(<AnswerReviewsScreen />));
    expect(await screen.findByText('Not asked.')).toBeTruthy();
    // Keeping it needs a reason.
    await fireEvent.press(screen.getByTestId('answer-review-refuse'));
    await tapInSheet(await screen.findByTestId('answer-review-send'));
    expect(sent).toEqual([]);
    await fireEvent.changeText(
        screen.getByTestId('answer-review-reason'),
        'It was asked.',
    );
    await tapInSheet(screen.getByTestId('answer-review-send'));
    await waitFor(() =>
        expect(sent.at(-1)).toEqual({
            method: 'POST',
            path: '/answer-reviews/r1/decision',
            body: { accept: false, note: 'It was asked.' },
        }),
    );
    await fireEvent.press(await screen.findByTestId('answer-review-accept'));
    await waitFor(() => expect(sent.at(-1)?.body).toEqual({ accept: true }));
    // Deciding is not reading for the member.
    expect(sent.some((c) => c.path.endsWith('/seen'))).toBe(false);
});

it('shows topics with conversations, and none while they are off', async () => {
    state = { ...on, can_decide: true, managers: true };
    mockParams = { view: 'topics' };
    topics = [
        {
            topic: 'price',
            issue: 'incomplete',
            conversations: 3,
            examples: [
                {
                    conversation: { id: CONV, customer: 'Sample Customer' },
                    reason: 'No price.',
                    answered_at: '2026-12-20T08:00:00Z',
                },
            ],
        },
    ];
    const { unmount } = await render(wrap(<AnswerReviewsScreen />));
    expect(
        await screen.findByText('A part of the question stays open'),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId('answer-review-example'));
    expect(mockPush).toHaveBeenCalledWith(`/inbox/${CONV}`);
    await unmount();
    state = { ...on, can_decide: true };
    await render(wrap(<AnswerReviewsScreen />));
    expect(await screen.findByText(en.topics.off)).toBeTruthy();
    expect(screen.queryByTestId('answer-review-topic')).toBeNull();
});

it('asks before it switches on, with the legal note', async () => {
    state = { ...off, available: true, can_change: true };
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(wrap(<AnswerReviewsScreen />));
    await fireEvent(
        await screen.findByTestId('answer-reviews-enabled'),
        'valueChange',
        true,
    );
    expect(sent).toEqual([]);
    const [title, body, buttons] = alert.mock.calls[0]! as [
        string,
        string,
        AlertButton[],
    ];
    expect([title, body]).toEqual([
        en.settings.confirmOn,
        `${en.settings.legalTitle}. ${en.settings.legal}`,
    ]);
    await act(async () => buttons[1]!.onPress?.());
    await waitFor(() =>
        expect(sent).toEqual([
            {
                method: 'PUT',
                path: '/answer-reviews/settings',
                body: { enabled: true, managers: false },
            },
        ]),
    );
});

it('cannot be switched on without the platform', async () => {
    state = { ...off, needs_permit: true, can_change: true };
    await render(wrap(<AnswerReviewsScreen />));
    expect(await screen.findByText(en.settings.region)).toBeTruthy();
    expect(screen.getByTestId('answer-reviews-enabled').props.disabled).toBe(
        true,
    );
});

// Only the promise "never" speaks of ratings; no word of a review does, and
// nothing says the text has been approved by a lawyer.
it.each(Object.entries({ en, tr, de, fr, es, it: it_ }))(
    'has no rating words: %s',
    (_locale, m) => {
        const { about, description, ...rest } = m;
        const words = (v: unknown): string[] =>
            typeof v === 'string'
                ? [v]
                : Object.values(v as object).flatMap(words);
        const text = words(rest).join('\n').toLowerCase();
        expect(text).not.toMatch(
            /score|rating|\bstars?\b|★|\bpuan|yıldız|\bpunkte\b|\bsterne?\b|étoile|puntuaci|estrella|punteggi|\bstelle\b/,
        );
        expect(words({ about, description, rest }).join('\n')).not.toMatch(
            /legally approved|hukuken onay|rechtlich geprüft|juridiquement approuv|legalmente aprobad|legalmente approvat/i,
        );
    },
);
