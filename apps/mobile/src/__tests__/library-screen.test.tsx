import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import { AssetDetail } from '@/features/library/asset-detail';
import { LibraryScreen } from '@/features/library/library-screen';
import { LibraryPicker } from '@/features/library/picker';
import { LibrarySettingsView } from '@/features/library/library-settings';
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
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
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

let mockWidth = 390;
jest.mock('@/design/layout', () => {
    const actual = jest.requireActual('@/design/layout');
    return {
        ...actual,
        useLayout: () => actual.layoutFor(mockWidth, 844),
    };
});

const WS = 'app.messora.tech~t1';

const asset = (id: string, name: string, kind = 'image', extra = {}) => ({
    id,
    name,
    kind,
    mime_type: kind === 'image' ? 'image/jpeg' : 'application/pdf',
    size_bytes: 2048,
    checksum: 'c',
    folder: '',
    tags: [],
    visibility: 'team',
    has_thumbnail: false,
    use_count: 1,
    owner_id: 'u1',
    owner_name: 'Ayşe',
    created_at: '2026-11-01T00:00:00Z',
    updated_at: '2026-11-01T00:00:00Z',
    ...extra,
});

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

let calls: { url: URL; method: string; body?: string }[] = [];

function mockApi() {
    calls = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        const body = req.method === 'GET' ? undefined : await req.text();
        calls.push({ url, method: req.method, body });
        const meta = { request_id: 'r' };
        if (url.pathname === '/api/v1/library/assets/a1/link')
            return json({
                data: {
                    url: 'https://app.messora.tech/l/abc',
                    expires_at: '2026-12-02T10:00:00Z',
                },
                meta,
            });
        if (
            url.pathname === '/api/v1/library/assets/a1' &&
            req.method === 'DELETE'
        )
            return new Response(null, { status: 204 });
        if (url.pathname === '/api/v1/library/assets/a1') {
            if (req.method === 'PATCH')
                return json({
                    data: asset('a1', 'winter.jpg', 'image', {
                        visibility: 'private',
                    }),
                    meta,
                });
            return json({
                data: {
                    ...asset('a1', 'winter.jpg'),
                    uses: [
                        {
                            kind: 'campaign',
                            id: 'c1',
                            label: 'Winter sale',
                            status: 'running',
                            active: true,
                            used_at: '2026-11-20T00:00:00Z',
                        },
                    ],
                },
                meta,
            });
        }
        switch (url.pathname) {
            case '/api/v1/me':
                return json({
                    data: {
                        permissions: [
                            'library.read',
                            'library.upload',
                            'library.manage',
                        ],
                        user: { id: 'u1' },
                    },
                    meta,
                });
            case '/api/v1/library':
                return json({
                    data: {
                        assets: 2,
                        library_bytes: 4096,
                        storage_used: 4096,
                        storage_limit: null,
                        folders: ['Campaigns'],
                        tags: ['sale'],
                        settings: { share_by_default: true },
                    },
                    meta,
                });
            case '/api/v1/library/assets': {
                const kind = url.searchParams.get('kind');
                const all = [
                    asset('a1', 'winter.jpg'),
                    asset('a2', 'menu.pdf', 'document'),
                ];
                return json({
                    data: all.filter((a) => !kind || a.kind === kind),
                    meta,
                });
            }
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

/** A native (SwiftUI) text with this content. */
const nativeText = (text: string) =>
    screen.container.queryAll((n) => n.props.text === text)[0];

/** The native menu item (SwiftUI button) with this label. */
const menuItem = (label: string) =>
    screen.container.queryAll((n) => n.props.label === label)[0];

/**
 * Presses a pressable inside a native sheet. Expo UI presents the sheet
 * from a zero-size host with `pointerEvents="none"`, which the testing
 * library treats as untouchable, so the press handler is called directly.
 */
const tapInSheet = async (testID: string) => {
    const el = screen.getByTestId(testID);
    await act(async () => el.props.onClick({ nativeEvent: {} }));
};

test('phones: the grid filters by kind and opens a file', async () => {
    mockWidth = 390;
    await render(wrap(<LibraryScreen />));
    expect(await screen.findByText('winter.jpg')).toBeTruthy();
    expect(screen.getByText('menu.pdf')).toBeTruthy();
    expect(await screen.findByTestId('library-upload-open')).toBeTruthy();
    // Folders and tags of the library become filter menus.
    expect(await screen.findByTestId('library-folder')).toBeTruthy();
    expect(menuItem('Campaigns')).toBeTruthy();
    expect(menuItem('sale')).toBeTruthy();
    // Adding a file starts from a menu of sources.
    expect(menuItem('Camera')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('library-kind-document'));
    await waitFor(() => expect(screen.queryByText('winter.jpg')).toBeNull());
    expect(
        calls.some((c) => c.url.searchParams.get('kind') === 'document'),
    ).toBe(true);

    await fireEvent.press(screen.getByTestId('library-asset-a2'));
    expect(mockPush).toHaveBeenCalledWith('/library/a2');
});

test('tablets: the file opens beside the grid with where it is used', async () => {
    mockWidth = 1194;
    await render(wrap(<LibraryScreen />));
    expect(
        await screen.findByText('Select a file to see its details.'),
    ).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('library-asset-a1'));
    expect(mockPush).not.toHaveBeenCalled();
    await waitFor(() => expect(nativeText('Winter sale')).toBeTruthy());
    expect(nativeText('In use')).toBeTruthy();

    // The owner makes it private again.
    await fireEvent(screen.getByTestId('asset-share'), 'isOnChange', {
        nativeEvent: { isOn: false },
    });
    await waitFor(() =>
        expect(
            calls.find(
                (c) =>
                    c.method === 'PATCH' &&
                    c.url.pathname === '/api/v1/library/assets/a1',
            )?.body,
        ).toBe(JSON.stringify({ visibility: 'private' })),
    );
});

test('the file screen shows its details, renames, copies a link and deletes', async () => {
    mockWidth = 390;
    const alert = jest.spyOn(Alert, 'alert');
    const deleted = jest.fn();
    await render(wrap(<AssetDetail id="a1" onDeleted={deleted} />));
    expect(await screen.findByTestId('asset-detail')).toBeTruthy();
    // The details: only the facts the API gives.
    expect(screen.getByTestId('asset-fact-type')).toBeTruthy();
    expect(nativeText('Image · image/jpeg')).toBeTruthy();
    expect(nativeText('2 KB')).toBeTruthy();
    expect(nativeText('Ayşe')).toBeTruthy();
    expect(screen.queryByTestId('asset-fact-duration')).toBeNull();
    expect(nativeText('Used 1 time')).toBeTruthy();

    // Copy link: a signed link on the clipboard.
    await fireEvent(screen.getByTestId('asset-link'), 'buttonPress');
    await waitFor(() =>
        expect(Clipboard.setStringAsync).toHaveBeenCalledWith(
            'https://app.messora.tech/l/abc',
        ),
    );

    // Rename in a sheet, saved from its header.
    await fireEvent(screen.getByTestId('asset-rename'), 'buttonPress');
    await fireEvent.changeText(
        await screen.findByTestId('asset-name'),
        'summer.jpg',
    );
    await tapInSheet('asset-save');
    await waitFor(() =>
        expect(
            calls.find(
                (c) =>
                    c.method === 'PATCH' &&
                    c.url.pathname === '/api/v1/library/assets/a1',
            )?.body,
        ).toBe(JSON.stringify({ name: 'summer.jpg' })),
    );

    // Delete asks first.
    await fireEvent(screen.getByTestId('asset-delete'), 'buttonPress');
    expect(alert).toHaveBeenCalledWith(
        'Delete winter.jpg?',
        expect.any(String),
        expect.any(Array),
        expect.any(Object),
    );
    const buttons = alert.mock.calls[0]![2]!;
    await act(async () => buttons[1]!.onPress?.());
    await waitFor(() => expect(deleted).toHaveBeenCalled());
    expect(
        calls.some(
            (c) =>
                c.method === 'DELETE' &&
                c.url.pathname === '/api/v1/library/assets/a1',
        ),
    ).toBe(true);
});

test('the picker lists files of the allowed kinds and picks one', async () => {
    mockWidth = 390;
    const onPick = jest.fn();
    const onClose = jest.fn();
    await render(
        wrap(
            <LibraryPicker
                visible
                kinds={['image']}
                onPick={onPick}
                onClose={onClose}
            />,
        ),
    );
    expect(await screen.findByText('winter.jpg')).toBeTruthy();
    expect(screen.queryByText('menu.pdf')).toBeNull();
    expect(calls.some((c) => c.url.searchParams.get('kind') === 'image')).toBe(
        true,
    );
    // Rows of a native sheet: see tapInSheet.
    await tapInSheet('library-pick-a1');
    expect(onPick).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'a1', name: 'winter.jpg' }),
    );
    expect(onClose).toHaveBeenCalled();
});

test('settings show the storage and change the sharing default', async () => {
    mockWidth = 390;
    await render(wrap(<LibrarySettingsView />));
    await fireEvent(
        await screen.findByTestId('library-share-default'),
        'isOnChange',
        {
            nativeEvent: { isOn: false },
        },
    );
    await waitFor(() =>
        expect(
            calls.find(
                (c) =>
                    c.method === 'PUT' &&
                    c.url.pathname === '/api/v1/library/settings',
            )?.body,
        ).toBe(JSON.stringify({ share_by_default: false })),
    );
});
