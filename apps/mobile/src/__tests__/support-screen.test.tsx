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
    canRate,
    clientContext,
    fitsLimits,
    newTicketBody,
    supportUserAgent,
} from '@/features/support/api';
import { NewTicketForm } from '@/features/support/new-ticket';
import { TicketView } from '@/features/support/ticket-view';
import { SupportScreen } from '@/features/support/support-screen';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui/kit';
import { WorkspaceProvider } from '@/workspace/workspaces';

jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-sharing', () => ({}));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));
jest.mock('expo-audio', () => ({
    useAudioPlayer: () => ({ play: jest.fn(), pause: jest.fn() }),
    useAudioPlayerStatus: () => ({
        playing: false,
        duration: 3,
        currentTime: 0,
    }),
}));
jest.mock('expo-video', () => ({
    useVideoPlayer: () => ({}),
    VideoView: () => null,
}));
jest.mock('expo-application', () => ({
    nativeApplicationVersion: '1.2.0',
    nativeBuildVersion: '12',
}));
jest.mock('expo-device', () => ({
    osName: 'Android',
    osVersion: '15',
    modelName: 'Pixel 8',
}));

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
    useRouter: () => ({
        push: mockPush,
        back: jest.fn(),
        replace: jest.fn(),
        canGoBack: () => true,
    }),
    // The native header: render its buttons inline.
    Stack: {
        Screen: ({
            options,
        }: {
            options?: { headerRight?: () => ReactNode };
        }) => options?.headerRight?.() ?? null,
    },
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

const ticket = (id: string, extra = {}) => ({
    id,
    number: `MSR-T-00000${id.slice(-1)}`,
    category: 'technical',
    priority: 'normal',
    status: 'open',
    subject: id === 't1' ? 'Campaign stuck' : 'Template rejected',
    description: 'It **stopped** at 40%.',
    context: {},
    source: 'panel',
    created_by: { id: 'u1', name: 'Ayşe' },
    merged_into: null,
    first_responded_at: null,
    resolved_at: null,
    closed_at: null,
    last_activity_at: '2026-11-28T10:00:00Z',
    last_support_reply_at: null,
    unread: id === 't1',
    reply_count: 1,
    rating: null,
    rating_comment: '',
    rated_at: null,
    created_at: '2026-11-28T09:00:00Z',
    can_reply: true,
    ...extra,
});

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

let calls: {
    url: URL;
    method: string;
    body?: string;
    headers: Headers;
}[] = [];
let detailStatus = 'open';

function mockApi() {
    calls = [];
    detailStatus = 'open';
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        const body = req.method === 'GET' ? undefined : await req.text();
        calls.push({ url, method: req.method, body, headers: req.headers });
        const meta = { request_id: 'r' };
        const detail = (extra = {}) =>
            json({
                data: {
                    ...ticket('t1', { status: detailStatus, ...extra }),
                    attachments: [],
                    messages: [
                        {
                            id: 'm1',
                            author_kind: 'support',
                            author: { id: 's1', name: 'Deniz' },
                            body: 'We are **on it**.',
                            internal: false,
                            event: null,
                            event_data: {},
                            attachments: [],
                            created_at: '2026-11-28T09:30:00Z',
                        },
                    ],
                },
                meta,
            });
        switch (`${req.method} ${url.pathname}`) {
            case 'GET /api/v1/me':
                return json({
                    data: { permissions: [], user: { id: 'u1' } },
                    meta,
                });
            case 'GET /api/v1/support/summary':
                return json({ data: { open: 2, unread: 1 }, meta });
            case 'GET /api/v1/support/options':
                return json({
                    data: {
                        app_version: '0.13.0',
                        categories: [
                            { key: 'technical', label: 'Technical problem' },
                            { key: 'billing', label: 'Billing question' },
                        ],
                        priorities: ['low', 'normal', 'high'],
                        attachments: {
                            max_bytes: 10_000_000,
                            max_files: 5,
                            allowed_types: ['image/*', 'application/pdf'],
                        },
                    },
                    meta,
                });
            case 'GET /api/v1/support/tickets': {
                const status = url.searchParams.get('status');
                const all = [ticket('t1'), ticket('t2', { status: 'closed' })];
                return json({
                    data: all.filter((x) => !status || x.status === status),
                    meta,
                });
            }
            case 'GET /api/v1/support/tickets/t1':
                return detail();
            case 'POST /api/v1/support/tickets/t1/messages':
                return detail();
            case 'POST /api/v1/support/tickets/t1/close':
                detailStatus = 'closed';
                return detail();
            case 'PUT /api/v1/support/tickets/t1/rating':
                return detail({ rating: 5 });
            case 'POST /api/v1/support/tickets':
                return json(
                    {
                        data: {
                            ...ticket('t9'),
                            messages: [],
                            attachments: [],
                        },
                        meta,
                    },
                    201,
                );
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
    mockPush.mockClear();
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mockApi();
});
afterEach(() => jest.restoreAllMocks());

test('new ticket body and context', () => {
    const ctx = clientContext(
        { host: 'acme.messora.tech' },
        '/inbox/abc',
        { width: 390.4, height: 844 },
        'tr-TR',
    );
    expect(ctx).toMatchObject({
        page_url: 'messora-app://acme.messora.tech/inbox/abc',
        viewport: '390x844',
        locale: 'tr-TR',
    });
    expect(
        newTicketBody({
            category: 'technical',
            subject: '  Help  ',
            description: ' body ',
            priority: 'normal',
            attachmentIds: [],
        }),
    ).toEqual({ category: 'technical', subject: 'Help', description: 'body' });
    expect(
        newTicketBody({
            category: 'technical',
            subject: 'Help',
            description: 'body',
            priority: 'high',
            attachmentIds: ['a1'],
            context: ctx,
        }),
    ).toMatchObject({ priority: 'high', attachment_ids: ['a1'], context: ctx });
    expect(supportUserAgent()).toBe(
        'MessoraMobile/1.2.0 (12) (Android 15; Pixel 8)',
    );
    const limits = {
        max_bytes: 100,
        max_files: 3,
        allowed_types: ['image/*', 'application/pdf'],
    };
    expect(fitsLimits({ mimeType: 'image/png' }, limits)).toBe('ok');
    expect(fitsLimits({ mimeType: 'video/mp4' }, limits)).toBe('type');
    expect(fitsLimits({ mimeType: 'image/png', size: 200 }, limits)).toBe(
        'size',
    );
    expect(canRate(ticket('t', { status: 'closed' }) as never)).toBe(true);
    expect(canRate(ticket('t') as never)).toBe(false);
});

test('phones: tickets with status filter and a push to the thread', async () => {
    mockWidth = 390;
    await render(wrap(<SupportScreen />));
    expect(await screen.findByText('Campaign stuck')).toBeTruthy();
    expect(screen.getByText('Template rejected')).toBeTruthy();
    expect(await screen.findByText('2 open · 1 with a new reply')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('support-status-closed'));
    await waitFor(() =>
        expect(screen.queryByText('Campaign stuck')).toBeNull(),
    );
    await fireEvent.press(await screen.findByTestId('ticket-t2'));
    expect(mockPush).toHaveBeenCalledWith('/support/t2');
});

test('tablets: the thread, a reply, closing and the rating', async () => {
    mockWidth = 1194;
    await render(wrap(<SupportScreen />));
    await fireEvent.press(await screen.findByTestId('ticket-t1'));
    expect(await screen.findByTestId('ticket-message-m1')).toBeTruthy();
    expect(screen.getByText('on it')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('ticket-reply'), 'Thanks!');
    await fireEvent.press(screen.getByTestId('ticket-reply-send'));
    await waitFor(() =>
        expect(
            calls.find((c) => c.url.pathname.endsWith('/t1/messages'))?.body,
        ).toBe(JSON.stringify({ body: 'Thanks!' })),
    );

    await fireEvent.press(screen.getByTestId('ticket-toggle'));
    expect(await screen.findByTestId('ticket-rating')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('rating-5'));
    await fireEvent(screen.getByTestId('rating-send'), 'buttonPress');
    await waitFor(() =>
        expect(
            calls.find((c) => c.url.pathname.endsWith('/t1/rating'))?.body,
        ).toBe(JSON.stringify({ rating: 5 })),
    );
});

test('new ticket: validation, then the body with context and the app', async () => {
    mockWidth = 390;
    const onCreated = jest.fn();
    await render(
        wrap(<NewTicketForm fromRoute="/campaigns/c1" onCreated={onCreated} />),
    );
    await fireEvent.press(await screen.findByTestId('ticket-send'));
    expect(screen.getByText('Choose a category.')).toBeTruthy();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
    // The context the ticket carries is shown before sending.
    expect(
        screen.getByText('Screen: messora-app://app.messora.tech/campaigns/c1'),
    ).toBeTruthy();

    await fireEvent.press(screen.getByTestId('ticket-category-technical'));
    await fireEvent.changeText(screen.getByTestId('ticket-subject'), 'Stuck');
    await fireEvent.changeText(
        screen.getByTestId('ticket-description'),
        'It stopped',
    );
    // The toolbar formats the selected word.
    await fireEvent(
        screen.getByTestId('ticket-description'),
        'selectionChange',
        {
            nativeEvent: { selection: { start: 3, end: 10 } },
        },
    );
    await fireEvent.press(screen.getByTestId('md-bold'));
    await fireEvent.press(screen.getByTestId('ticket-send'));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    const post = calls.find(
        (c) =>
            c.method === 'POST' && c.url.pathname === '/api/v1/support/tickets',
    )!;
    const body = JSON.parse(post.body!);
    expect(body).toMatchObject({
        category: 'technical',
        subject: 'Stuck',
        description: 'It **stopped**',
        context: { page_url: 'messora-app://app.messora.tech/campaigns/c1' },
    });
    expect(post.headers.get('User-Agent')).toBe(
        'MessoraMobile/1.2.0 (12) (Android 15; Pixel 8)',
    );
});

/**
 * A tap inside a native sheet: in tests the sheet's host takes no touches
 * (pointerEvents none), so call the pressable's click handler.
 */
const tapInSheet = (el: { props: { onClick?: (e: object) => void } }) =>
    act(async () => el.props.onClick?.({ nativeEvent: {} }));

test('phones: the ticket is a chat with close in the header', async () => {
    mockWidth = 390;
    await render(wrap(<TicketView id="t1" />));
    // Your message on the right, support's on the left; the composer below.
    expect(await screen.findByTestId('ticket-message-m1')).toBeTruthy();
    expect(screen.getByTestId('ticket-composer')).toBeTruthy();
    expect(screen.getByTestId('ticket-reply-send')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('ticket-toggle'));
    await waitFor(() =>
        expect(calls.some((c) => c.url.pathname.endsWith('/t1/close'))).toBe(
            true,
        ),
    );
});

test('feedback: a mood, then send', async () => {
    mockWidth = 390;
    await render(wrap(<SupportScreen />));
    await fireEvent.press(await screen.findByTestId('support-feedback'));
    expect(await screen.findByTestId('feedback-sheet')).toBeTruthy();
    await tapInSheet(screen.getByTestId('feedback-4'));
    await tapInSheet(screen.getByTestId('feedback-send'));
    await waitFor(() =>
        expect(
            calls.find((c) => c.url.pathname === '/api/v1/support/feedback'),
        ).toBeTruthy(),
    );
    const body = JSON.parse(
        calls.find((c) => c.url.pathname === '/api/v1/support/feedback')!.body!,
    );
    expect(body).toMatchObject({ rating: 4 });
});
