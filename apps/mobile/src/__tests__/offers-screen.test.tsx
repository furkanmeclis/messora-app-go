import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import { OfferFormScreen } from '@/features/offers/offer-form';
import { OfferGuideScreen } from '@/features/offers/offer-guide';
import { OffersScreen } from '@/features/offers/offers-screen';
import { I18nProvider } from '@/i18n/i18n';
import { outbox } from '@/outbox/outbox';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ConfirmProvider, ToastProvider } from '@/ui/kit';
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

jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-sharing', () => ({}));
jest.mock('expo-audio', () => ({
    useAudioPlayer: () => ({}),
    useAudioPlayerStatus: () => ({}),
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
const O1 = '019a8c2e-4f1b-7a13-9c3d-5e7a10000013';
const C1 = '019a8c2e-4f1b-7a13-9c3d-5e7a10000c01';
const C2 = '019a8c2e-4f1b-7a13-9c3d-5e7a10000c02';

const offer = {
    id: O1,
    title: 'Winter sale',
    description: 'All coats',
    discount_text: '25% off',
    product: 'Coats',
    starts_at: '2026-11-25T00:00:00Z',
    ends_at: '2026-12-30T21:00:00Z',
    status: 'active',
    image_asset_id: null,
    image_url: null,
    image_media_id: null,
    cta_url: null,
    coupon_code: 'WINTER25',
    template_id: null,
    created_at: '2026-11-20T10:00:00Z',
    updated_at: '2026-11-20T10:00:00Z',
};

const conversation = (id: string, name: string, open: boolean) => ({
    id,
    status: 'open',
    contact: { id: `k${id}`, name, profile_name: '', phone: '+90532000000' },
    phone_number: { id: 'pn1', account_id: 'acc1' },
    window_open: open,
    window_expires_at: open
        ? new Date(Date.now() + 3600_000).toISOString()
        : null,
    unread_count: 0,
    last_message_at: '2026-11-28T10:00:00Z',
});

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

let posts: unknown[] = [];
let deleted: string[] = [];
let offers: unknown[] = [];

function mockApi() {
    posts = [];
    deleted = [];
    offers = [offer];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        const meta = { request_id: 'r' };
        const p = url.pathname.replace('/api/v1', '');
        if (req.method === 'POST' && p === '/offers') {
            const body = await req.json();
            posts.push(body);
            return json({ data: { ...offer, ...body, id: O1 }, meta }, 201);
        }
        if (req.method === 'DELETE') {
            deleted.push(p);
            return new Response(null, { status: 204 });
        }
        switch (p) {
            case '/me':
                return json({
                    data: {
                        permissions: [
                            'templates.read',
                            'templates.manage',
                            'conversations.reply',
                            'conversations.read',
                        ],
                        user: {},
                    },
                    meta,
                });
            case '/offers':
                return json({ data: offers, meta });
            case `/offers/${O1}`:
                return json({ data: offer, meta });
            case '/conversations':
                return json({
                    data: [
                        conversation(C1, 'Ayşe Yılmaz', true),
                        conversation(C2, 'Mehmet Kaya', false),
                    ],
                    meta,
                });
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
    outbox.update(() => []);
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mockApi();
});
afterEach(() => jest.restoreAllMocks());

/**
 * Presses a row inside a native sheet. Expo UI presents the sheet from a
 * zero-size host with `pointerEvents="none"`, which the testing library
 * treats as untouchable, so the row's handler is called directly.
 */
const tapInSheet = async (testID: string) => {
    const row = screen.getByTestId(testID);
    await act(async () => row.props.onClick({ nativeEvent: {} }));
};

/** A native (SwiftUI) text with this content. */
const nativeText = (text: string) =>
    screen.container.queryAll((n) => n.props.text === text)[0];

/** The native menu item (SwiftUI button) with this label. */
const menuItem = (label: string) =>
    screen.container.queryAll((n) => n.props.label === label)[0]!;

test('phones: the list opens an offer', async () => {
    mockWidth = 390;
    await render(wrap(<OffersScreen />));
    expect(await screen.findByText('Winter sale')).toBeTruthy();
    expect(screen.getByText('Active')).toBeTruthy();
    expect(await screen.findByTestId('offers-add')).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`offer-row-${O1}`));
    expect(mockPush).toHaveBeenCalledWith(`/offers/${O1}`);
});

test('tablets: send the offer into a conversation with an open window', async () => {
    mockWidth = 1194;
    await render(wrap(<OffersScreen />));
    await fireEvent.press(await screen.findByTestId(`offer-row-${O1}`));
    await fireEvent(await screen.findByTestId('offer-send'), 'buttonPress');
    expect(await screen.findByText('Ayşe Yılmaz')).toBeTruthy();

    // Closed window and no template: nothing is queued.
    await tapInSheet(`offer-send-${C2}`);
    expect(
        await screen.findByText(/The window is closed and the offer has no/),
    ).toBeTruthy();
    expect(outbox.snapshot).toHaveLength(0);

    await tapInSheet(`offer-send-${C1}`);
    expect(outbox.snapshot).toHaveLength(1);
    expect(outbox.snapshot[0]).toMatchObject({
        conversationId: C1,
        phoneNumberId: 'pn1',
        payload: {
            type: 'raw',
            body: { type: 'text' },
            preview: 'Winter sale',
        },
    });
    expect(await screen.findByText('Offer sent to Ayşe Yılmaz.')).toBeTruthy();
});

test('deleting asks with the offer in the title; cancel keeps it', async () => {
    mockWidth = 1194;
    await render(
        wrap(
            <ConfirmProvider>
                <OffersScreen />
            </ConfirmProvider>,
        ),
    );
    await fireEvent.press(await screen.findByTestId(`offer-row-${O1}`));
    await fireEvent(await screen.findByTestId('offer-delete'), 'buttonPress');
    expect(await screen.findByText('Delete Winter sale?')).toBeTruthy();
    await tapInSheet('confirm-cancel');
    expect(deleted).toEqual([]);

    await fireEvent(screen.getByTestId('offer-delete'), 'buttonPress');
    await tapInSheet('confirm-ok');
    await waitFor(() => expect(deleted).toEqual([`/offers/${O1}`]));
});

test('an empty list offers the first offer', async () => {
    mockWidth = 390;
    offers = [];
    await render(wrap(<OffersScreen />));
    expect(await screen.findByTestId('state-empty')).toBeTruthy();
    await fireEvent.press(screen.getByText('New offer'));
    expect(mockPush).toHaveBeenCalledWith('/offers/new');
});

test('phones: the search and status filters narrow the list', async () => {
    mockWidth = 390;
    await render(wrap(<OffersScreen />));
    expect(await screen.findByText('Winter sale')).toBeTruthy();
    // Long press menu offers edit and delete for managers.
    expect(menuItem('Edit offer')).toBeTruthy();
    // Choices are toggles in the native menu.
    await fireEvent(menuItem('Draft'), 'isOnChange', {
        nativeEvent: { isOn: true },
    });
    expect(await screen.findByText('No matching offers')).toBeTruthy();
    await fireEvent(menuItem('All'), 'isOnChange', {
        nativeEvent: { isOn: true },
    });
    expect(await screen.findByText('Winter sale')).toBeTruthy();
});

test('creating an offer checks the title and posts the form', async () => {
    mockWidth = 390;
    const done = jest.fn();
    await render(wrap(<OfferFormScreen onDone={done} />));
    await fireEvent.press(await screen.findByTestId('offer-save'));
    expect(await screen.findByTestId('offer-title-error')).toBeTruthy();
    expect(nativeText('Give the offer a title.')).toBeTruthy();
    expect(posts).toHaveLength(0);

    const type = (id: string, value: string) =>
        fireEvent(screen.getByTestId(id), 'textChange', {
            nativeEvent: { value },
        });
    await type('offer-title', 'Spring');
    await type('offer-discount', '10%');
    await fireEvent.press(screen.getByTestId('offer-save'));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({
        title: 'Spring',
        discount_text: '10%',
        status: 'scheduled',
    });
    expect(posts[0]).not.toHaveProperty('template_id');
    await waitFor(() => expect(done).toHaveBeenCalled());
});

test('the guided screen makes the offer and its template in one request', async () => {
    mockWidth = 390;
    const done = jest.fn();
    const alert = jest.spyOn(Alert, 'alert');
    await render(wrap(<OfferGuideScreen onDone={done} />));
    const type = (id: string, value: string) =>
        fireEvent(screen.getByTestId(id), 'textChange', {
            nativeEvent: { value },
        });
    // The title and the website are needed; nothing is sent yet.
    await fireEvent.press(await screen.findByTestId('offer-guide-submit'));
    expect(await screen.findByTestId('offer-guide-title-error')).toBeTruthy();
    expect(posts).toHaveLength(0);

    await type('offer-guide-title', 'Spring sale');
    await type('offer-guide-coupon', 'spring10');
    await type('offer-guide-url', 'https://shop.test/spring');
    // The recently used coupon is offered with one tap.
    expect(screen.getByTestId('offer-guide-recent-WINTER25')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('offer-guide-submit'));
    // One short confirmation: Meta's review time.
    await waitFor(() => expect(alert).toHaveBeenCalled());
    const [title, body, buttons] = alert.mock.calls[0]!;
    expect(title).toBe('Submit the template to Meta?');
    expect(body).toContain('48 hours');
    await act(async () => {
        buttons?.[1]?.onPress?.();
    });
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({
        title: 'Spring sale',
        coupon_code: 'SPRING10',
        cta_url: 'https://shop.test/spring',
        status: 'scheduled',
        template: {
            language: 'tr',
            button_text: 'Visit website',
            header: 'none',
        },
    });
    expect(
        (posts[0] as { template: { body: string } }).template.body,
    ).toContain('Use the code below');
    expect(posts[0]).not.toHaveProperty('template_id');
    await waitFor(() => expect(done).toHaveBeenCalled());
    alert.mockRestore();
});
