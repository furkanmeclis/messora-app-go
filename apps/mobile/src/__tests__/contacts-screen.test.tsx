import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react-native';
import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { ReactNode } from 'react';
import { BackHandler } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import { ContactDetail } from '@/features/contacts/contact-detail';
import { ContactFormSheet } from '@/features/contacts/contact-form';
import { ContactsScreen } from '@/features/contacts/contacts-screen';
import { I18nProvider } from '@/i18n/i18n';
import { dictionaries } from '@/i18n/messages';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui/kit';
import { WorkspaceProvider } from '@/workspace/workspaces';

jest.mock('expo-sharing', () => ({
    isAvailableAsync: jest.fn(async () => true),
    shareAsync: jest.fn(async () => undefined),
}));

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
    useFocusEffect: (effect: () => void | (() => void)) =>
        jest.requireActual('react').useEffect(effect, [effect]),
    useRouter: () => ({
        push: mockPush,
        back: jest.fn(),
        replace: jest.fn(),
        canGoBack: () => true,
    }),
    // The native header: its buttons inline, the search bar as a field.
    Stack: {
        Screen: ({
            options,
        }: {
            options?: {
                headerLeft?: () => ReactNode;
                headerRight?: () => ReactNode;
                headerSearchBarOptions?: {
                    onChangeText: (e: {
                        nativeEvent: { text: string };
                    }) => void;
                };
            };
        }) => {
            const { TextInput, View } = jest.requireActual('react-native');
            const search = options?.headerSearchBarOptions;
            return (
                <View>
                    {options?.headerLeft?.()}
                    {options?.headerRight?.()}
                    {search ? (
                        <TextInput
                            testID="header-search"
                            onChangeText={(text: string) =>
                                search.onChangeText({ nativeEvent: { text } })
                            }
                        />
                    ) : null}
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

const contact = (id: string, name: string, tags: string[] = []) => ({
    id,
    phone: '+90532123456' + id.slice(-1),
    name,
    profile_name: '',
    email: null,
    attributes: {},
    tags: tags.map((t) => ({ id: t, name: t.toUpperCase(), color: '#123456' })),
    group_ids: [],
    opted_out: false,
    source: 'webhook',
    consent: {
        marketing: { status: 'unknown' },
        service: { status: 'opted_in' },
    },
    created_at: '2026-11-01T00:00:00Z',
    updated_at: '2026-11-01T00:00:00Z',
});

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

type Call = { url: URL; method: string; body: unknown };
let calls: Call[] = [];
let permissions = ['contacts.read', 'contacts.create'];
let exportStatus = 200;
let bulkAnswers: Response[] = [];
/** Contacts past the first page, which only the count knows. */
let unloaded = 0;

function mockApi() {
    calls = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        const text = req.method === 'GET' ? '' : await req.text();
        calls.push({
            url,
            method: req.method,
            body: text ? JSON.parse(text) : undefined,
        });
        expect(req.headers.get('Authorization')).toBe('Bearer tok');
        const meta = { request_id: 'r' };
        const one = /^\/api\/v1\/contacts\/(c\d)$/.exec(url.pathname);
        if (one)
            return json({
                data: {
                    ...contact(one[1]!, 'Mehmet Kaya', ['vip']),
                    address_book_name:
                        one[1] === 'c1' ? 'Mehmet kuaför' : 'Mehmet Kaya',
                },
                meta,
            });
        switch (url.pathname) {
            case '/api/v1/contacts/bulk':
                return (
                    bulkAnswers.shift() ??
                    json({ data: { matched: 2, affected: 2 }, meta })
                );
            case '/api/v1/contact-exports':
                return exportStatus === 200
                    ? new Response('phone,name\n+905321234561,Ayşe Yılmaz\n', {
                          headers: { 'Content-Type': 'text/csv' },
                      })
                    : json(
                          { error: { code: 'FORBIDDEN', message: 'No' } },
                          exportStatus,
                      );
            case '/api/v1/me':
                return json({ data: { permissions, user: {} }, meta });
            case '/api/v1/groups':
                return json({
                    data: [
                        {
                            id: 'g1',
                            name: 'Bayiler',
                            description: '',
                            member_count: 4,
                            created_at: '2026-11-01T00:00:00Z',
                        },
                    ],
                    meta,
                });
            case '/api/v1/tags':
                return json({
                    data: [
                        {
                            id: 'vip',
                            name: 'VIP',
                            color: '#f00',
                            contact_count: 1,
                        },
                        {
                            id: 'new',
                            name: 'New',
                            color: '#0f0',
                            contact_count: 0,
                        },
                    ],
                    meta,
                });
            case '/api/v1/contacts': {
                if (req.method === 'POST')
                    return json(
                        { data: contact('c9', 'Zeynep Ak'), meta },
                        201,
                    );
                const tag = url.searchParams.get('tag_id');
                const q = url.searchParams.get('q');
                const all = [
                    contact('c1', 'Ayşe Yılmaz', ['vip']),
                    contact('c2', 'Mehmet Kaya'),
                ];
                const data = all.filter(
                    (c) =>
                        (!tag || c.tags.some((t) => t.id === tag)) &&
                        (!q || c.name.includes(q)),
                );
                // As the real API: only numbered pages have a total.
                return url.searchParams.has('page')
                    ? json({
                          data: data.slice(0, 1),
                          meta: { ...meta, total: data.length + unloaded },
                      })
                    : json({
                          data,
                          meta: unloaded
                              ? { ...meta, next_cursor: 'more' }
                              : meta,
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
            // No garbage-collection timers left behind after the test.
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

/**
 * A tap inside a native sheet: in tests the sheet's host does not take
 * touches (pointerEvents none), so call the pressable's click handler.
 */
const tapInSheet = (el: { props: { onClick?: (e: object) => void } }) =>
    act(async () => el.props.onClick?.({ nativeEvent: {} }));

/** A native menu's item (rendered as plain elements in jest). */
const menuItem = (label: string) =>
    screen.container.queryAll((n) => n.props.label === label)[0]!;

beforeEach(async () => {
    mockPush.mockClear();
    permissions = ['contacts.read', 'contacts.create'];
    exportStatus = 200;
    bulkAnswers = [];
    unloaded = 0;
    jest.mocked(Sharing.shareAsync).mockClear();
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mockApi();
});
afterEach(() => jest.restoreAllMocks());

test('lists contacts, filters by tag and opens a contact on phones', async () => {
    mockWidth = 390;
    await render(wrap(<ContactsScreen />));
    expect(await screen.findByText('Ayşe Yılmaz')).toBeTruthy();
    expect(screen.getByText('Mehmet Kaya')).toBeTruthy();
    expect(screen.getByText('2 contacts')).toBeTruthy();
    // The role may create contacts.
    expect(await screen.findByTestId('contacts-add')).toBeTruthy();

    // Checked choices are toggles in the native menu.
    await fireEvent(menuItem('VIP'), 'isOnChange', {
        nativeEvent: { isOn: true },
    });
    await waitFor(() => expect(screen.queryByText('Mehmet Kaya')).toBeNull());
    expect(calls.some((c) => c.url.searchParams.get('tag_id') === 'vip')).toBe(
        true,
    );

    await fireEvent.press(screen.getByTestId('contact-row-c1'));
    expect(mockPush).toHaveBeenCalledWith('/contacts/c1');
});

test('selects contacts and applies bulk actions the role allows', async () => {
    mockWidth = 390;
    permissions = ['contacts.read', 'contacts.update', 'contacts.delete'];
    await render(wrap(<ContactsScreen />));
    expect(await screen.findByText('Ayşe Yılmaz')).toBeTruthy();
    // A row's long-press menu starts the selection with that row.
    await fireEvent(menuItem('Select'), 'buttonPress');
    expect(await screen.findByTestId('contacts-bulk')).toBeTruthy();
    expect(screen.getByTestId('contact-row-c1')).toHaveProp(
        'accessibilityState',
        expect.objectContaining({ selected: true }),
    );
    // Without conversations.reply there is no "start a conversation".
    expect(screen.queryByTestId('bulk-message')).toBeNull();

    // Tap ticks the second row instead of opening it.
    await fireEvent.press(screen.getByTestId('contact-row-c2'));
    expect(mockPush).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('bulk-tags'));
    await tapInSheet(await screen.findByTestId('tag-toggle-new'));
    await tapInSheet(screen.getByTestId('bulk-tags-apply'));
    await waitFor(() =>
        expect(bulkBodies()).toEqual([
            { action: 'add_tag', tag_id: 'new', ids: ['c1', 'c2'] },
        ]),
    );
    // Done: the selection ends and its bar goes.
    expect(await screen.findByTestId('contacts-select')).toBeTruthy();
    expect(screen.queryByTestId('contacts-bulk')).toBeNull();
});

test('select all takes everyone who matches, also pages not loaded', async () => {
    mockWidth = 390;
    unloaded = 120;
    permissions = ['contacts.read', 'contacts.update'];
    await render(wrap(<ContactsScreen />));
    expect(await screen.findByText('122 contacts')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('contacts-select'));
    await fireEvent.press(await screen.findByTestId('contacts-select-all'));
    expect(await screen.findByText('122 contacts selected')).toBeTruthy();
    // One row out again: the filter minus that row.
    await fireEvent.press(screen.getByTestId('contact-row-c2'));
    expect(await screen.findByText('121 contacts selected')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('bulk-group'));
    await tapInSheet(await screen.findByTestId('bulk-group-g1'));
    await tapInSheet(screen.getByTestId('bulk-group-apply'));
    await waitFor(() =>
        expect(bulkBodies()).toEqual([
            {
                action: 'add_to_group',
                group_id: 'g1',
                filter: {},
                exclude_ids: ['c2'],
            },
        ]),
    );
});

test('Android’s back button leaves the selection, not the screen', async () => {
    mockWidth = 390;
    const add = jest.spyOn(BackHandler, 'addEventListener');
    await render(wrap(<ContactsScreen />));
    await fireEvent.press(await screen.findByTestId('contacts-select'));
    const back = add.mock.calls.at(-1)![1];
    await act(async () => expect((back as () => unknown)()).toBe(true));
    expect(await screen.findByTestId('contacts-select')).toBeTruthy();
});

const bulkBodies = () =>
    calls
        .filter((c) => c.url.pathname === '/api/v1/contacts/bulk')
        .map((c) => c.body);

test('adds several tags at once, also a new one', async () => {
    mockWidth = 390;
    permissions = ['contacts.read', 'contacts.update'];
    await render(wrap(<ContactsScreen />));
    expect(await screen.findByText('Ayşe Yılmaz')).toBeTruthy();
    await fireEvent(menuItem('Select'), 'buttonPress');
    await fireEvent.press(await screen.findByTestId('bulk-tags'));
    // Nothing picked yet: nothing to apply.
    expect(
        (await screen.findByTestId('bulk-tags-apply')).props.accessibilityState,
    ).toMatchObject({ disabled: true });
    await tapInSheet(await screen.findByTestId('tag-toggle-vip'));
    await tapInSheet(screen.getByTestId('tag-toggle-new'));
    await act(async () =>
        screen.getByTestId('tag-search').props.onChangeText(' Fuar '),
    );
    await tapInSheet(await screen.findByTestId('tag-create'));
    expect(screen.getByTestId('tag-chip-Fuar')).toBeTruthy();
    await tapInSheet(screen.getByTestId('bulk-tags-apply'));
    await waitFor(() =>
        expect(bulkBodies()).toEqual([
            { action: 'add_tag', tag_id: 'vip', ids: ['c1'] },
            { action: 'add_tag', tag_id: 'new', ids: ['c1'] },
            { action: 'add_tag', tag_name: 'Fuar', ids: ['c1'] },
        ]),
    );
    expect(
        await screen.findByText('3 tags added to the selected contact'),
    ).toBeTruthy();
    expect(await screen.findByTestId('contacts-select')).toBeTruthy();
});

test('a failed tag keeps the selection and says how far it got', async () => {
    mockWidth = 390;
    permissions = ['contacts.read', 'contacts.update'];
    bulkAnswers = [
        json({
            data: { matched: 1, affected: 1 },
            meta: { request_id: 'r' },
        }),
        json({ error: { code: 'RATE_LIMITED', message: 'Slow down' } }, 429),
    ];
    await render(wrap(<ContactsScreen />));
    expect(await screen.findByText('Ayşe Yılmaz')).toBeTruthy();
    await fireEvent(menuItem('Select'), 'buttonPress');
    await fireEvent.press(await screen.findByTestId('bulk-tags'));
    await tapInSheet(await screen.findByTestId('bulk-tag-mode-remove'));
    // A new name makes no sense when removing.
    await act(async () =>
        screen.getByTestId('tag-search').props.onChangeText('Fuar'),
    );
    expect(screen.queryByTestId('tag-create')).toBeNull();
    await act(async () =>
        screen.getByTestId('tag-search').props.onChangeText(''),
    );
    await tapInSheet(await screen.findByTestId('tag-toggle-vip'));
    await tapInSheet(screen.getByTestId('tag-toggle-new'));
    await tapInSheet(screen.getByTestId('bulk-tags-apply'));
    expect(
        await screen.findByText(/^Only 1 of 2 tags were applied\./),
    ).toBeTruthy();
    expect(screen.getByTestId('contacts-select-done')).toBeTruthy();
});

test('exports the filtered list as CSV to the share sheet', async () => {
    mockWidth = 390;
    permissions = ['contacts.read', 'contacts.export'];
    const write = jest.spyOn(File.prototype, 'write');
    await render(wrap(<ContactsScreen />));
    expect(await screen.findByText('Ayşe Yılmaz')).toBeTruthy();
    expect(
        await screen.findByLabelText('Export 2 contacts as CSV'),
    ).toBeTruthy();
    await fireEvent(menuItem('VIP'), 'isOnChange', {
        nativeEvent: { isOn: true },
    });
    await waitFor(() => expect(screen.queryByText('Mehmet Kaya')).toBeNull());
    await fireEvent.press(
        await screen.findByLabelText('Export 1 contact as CSV'),
    );
    await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalledTimes(1));
    const call = calls.find((c) => c.url.pathname.endsWith('/contact-exports'));
    expect(Object.fromEntries(call!.url.searchParams)).toEqual({
        format: 'csv',
        tag_id: 'vip',
    });
    expect(write).toHaveBeenCalledWith(expect.stringContaining('Ayşe Yılmaz'));
    expect(Sharing.shareAsync).toHaveBeenCalledWith(
        expect.stringMatching(
            /contact-exports\/messora-contacts-\d{4}-\d\d-\d\d\.csv$/,
        ),
        expect.objectContaining({ mimeType: 'text/csv' }),
    );
});

test('a refused export says why and shares nothing', async () => {
    mockWidth = 390;
    permissions = ['contacts.read', 'contacts.export'];
    exportStatus = 403;
    await render(wrap(<ContactsScreen />));
    expect(await screen.findByText('Ayşe Yılmaz')).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('contacts-export'));
    expect(
        await screen.findByText(dictionaries.en.errors.FORBIDDEN),
    ).toBeTruthy();
    expect(Sharing.shareAsync).not.toHaveBeenCalled();
});

test('without contacts.export there is no export', async () => {
    mockWidth = 390;
    await render(wrap(<ContactsScreen />));
    expect(await screen.findByTestId('contacts-add')).toBeTruthy();
    expect(screen.queryByTestId('contacts-export')).toBeNull();
});

test('a read-only role selects but gets no tag or delete actions', async () => {
    mockWidth = 390;
    await render(wrap(<ContactsScreen />));
    await fireEvent.press(await screen.findByTestId('contacts-select'));
    expect(await screen.findByTestId('contacts-select-done')).toBeTruthy();
    expect(screen.queryByTestId('bulk-tags')).toBeNull();
    expect(screen.queryByTestId('bulk-delete')).toBeNull();
    expect(screen.getByLabelText('Share as vCard')).toBeTruthy();
});

test('searches from the header after typing stops', async () => {
    mockWidth = 390;
    await render(wrap(<ContactsScreen />));
    expect(await screen.findByText('Ayşe Yılmaz')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('header-search'), 'Meh');
    // Nothing is sent while typing; the search goes out after a pause.
    expect(calls.some((c) => c.url.searchParams.get('q') === 'Meh')).toBe(
        false,
    );
    await waitFor(() => expect(screen.queryByText('Ayşe Yılmaz')).toBeNull(), {
        timeout: 2000,
    });
    expect(screen.getByText('Mehmet Kaya')).toBeTruthy();
    expect(calls.some((c) => c.url.searchParams.get('q') === 'Meh')).toBe(true);
});

test('tablets keep the list and the selected contact side by side', async () => {
    mockWidth = 1194;
    await render(wrap(<ContactsScreen />));
    expect(
        await screen.findByText('Select a contact to see their details.'),
    ).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('contact-row-c2'));
    expect(mockPush).not.toHaveBeenCalled();
    expect(await screen.findByTestId('contact-detail')).toBeTruthy();
});

test('the detail edits tags in a sheet and saves them at once', async () => {
    permissions = ['contacts.read', 'contacts.update'];
    await render(wrap(<ContactDetail id="c2" />));
    expect(await screen.findByTestId('contact-detail')).toBeTruthy();
    await fireEvent(
        await screen.findByTestId('contact-edit-tags'),
        'buttonPress',
    );
    await tapInSheet(screen.getByTestId('tag-toggle-new'));
    await tapInSheet(screen.getByTestId('tags-save'));
    await waitFor(() =>
        expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
            // Names: the API would make a tag named like an id.
            tags: ['VIP', 'New'],
        }),
    );
});

test('the detail shows the phone’s address book name when it differs', async () => {
    const first = await render(wrap(<ContactDetail id="c1" />));
    expect(await screen.findByTestId('contact-address-book')).toHaveTextContent(
        'In the phone’s address book: Mehmet kuaför',
    );
    await first.unmount();
    await render(wrap(<ContactDetail id="c2" />));
    expect(await screen.findByText('Mehmet Kaya')).toBeTruthy();
    expect(screen.queryByTestId('contact-address-book')).toBeNull();
});

test('a new contact is checked field by field and saved from the sheet', async () => {
    const saved = jest.fn();
    await render(
        wrap(<ContactFormSheet visible onClose={jest.fn()} onSaved={saved} />),
    );
    const type = (id: string, text: string) =>
        act(async () => screen.getByTestId(id).props.onChangeText(text));
    await type('contact-phone', '0532');
    await tapInSheet(screen.getByTestId('contact-save'));
    expect(await screen.findByTestId('contact-phone-error')).toBeTruthy();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);

    await type('contact-phone', '+90 532 111 22 33');
    await type('contact-name', 'Zeynep Ak');
    // Tags are the sheet's second page.
    await tapInSheet(screen.getByTestId('contact-form-tags'));
    await tapInSheet(await screen.findByTestId('tag-toggle-vip'));
    await tapInSheet(screen.getByTestId('contact-tags-done'));
    await tapInSheet(screen.getByTestId('contact-save'));
    await waitFor(() =>
        expect(saved).toHaveBeenCalledWith(
            expect.objectContaining({ id: 'c9' }),
        ),
    );
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({
        phone: '+905321112233',
        name: 'Zeynep Ak',
        tags: ['VIP'],
    });
});
