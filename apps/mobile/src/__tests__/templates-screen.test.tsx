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
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import { TemplateSheet } from '@/features/inbox/template-sheet';
import { TemplateBuilder } from '@/features/templates/builder';
import { TemplateDetail } from '@/features/templates/template-detail';
import { TemplateList } from '@/features/templates/template-list';
import { TemplatePicker } from '@/features/templates/template-picker';
import { TemplatesScreen } from '@/features/templates/templates-screen';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui/kit';
import { WorkspaceProvider, type Workspace } from '@/workspace/workspaces';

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

const write = (testID: string, value: string) =>
    fireEvent.changeText(screen.getByTestId(testID), value);

/** A press inside a sheet: its host takes no touches in tests. */
const tapInSheet = async (testID: string) => {
    const node = await screen.findByTestId(testID);
    await act(async () => {
        node.props.onClick?.({ nativeEvent: {} });
    });
};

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

let mockWidth = 390;
jest.mock('@/design/layout', () => {
    const actual = jest.requireActual('@/design/layout');
    return {
        ...actual,
        useLayout: () => actual.layoutFor(mockWidth, 844),
    };
});

const WS = 'app.messora.tech~t1';
const ACC = '019a8c2e-4f1b-7a0f-9c3d-5e7a1000000f';

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

const tpl = (id: string, name: string, status: string, components = []) => ({
    id,
    account_id: ACC,
    account_name: 'Acme WA',
    name,
    language: 'tr',
    category: 'MARKETING',
    status,
    parameter_format: 'POSITIONAL',
    rejected_reason: status === 'REJECTED' ? 'INVALID_FORMAT' : 'NONE',
    components: components.length
        ? components
        : [{ type: 'BODY', text: `Body of ${name}` }],
});

/** The endpoints of template management; a server before them says 404. */
const NEW =
    /^\/api\/v1\/(template-tags|templates\/t\d\/(tags|usage|timeline|stats))/;
let extended = true;
let userId: string | undefined;
/** What this server knows more about t1. */
let more: Record<string, unknown> = {};
let usage: Record<string, unknown> = {};
/** The library files behind t3. */
let files: object[] = [];
let patch: () => Response = () => json({ data: [], meta: {} });
const tags = [
    { id: 'g1', name: 'Season', color: 'amber', template_count: 1 },
    { id: 'g2', name: 'Orders', color: 'blue', template_count: 0 },
];
const plainUsage = {
    automation_count: 0,
    automations: [],
    campaign_count: 0,
    campaigns: [],
    customer_messages: false,
    offers: [],
    edit: {
        allowed: true,
        category_locked: true,
        limited: true,
        left_24h: 1,
        left_30d: 9,
    },
};

let calls: { method: string; url: URL; body?: unknown }[] = [];
let permissions = ['templates.read', 'templates.manage', 'channels.read'];

function mockApi() {
    calls = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        const text = req.method === 'GET' ? '' : await req.text();
        calls.push({
            method: req.method,
            url,
            body: text ? JSON.parse(text) : undefined,
        });
        const meta = { request_id: 'r' };
        if (!extended && (NEW.test(url.pathname) || req.method === 'PATCH'))
            return json(
                { error: { code: 'NOT_FOUND', message: 'Not found' }, meta },
                404,
            );
        if (req.method === 'PATCH' && url.pathname === '/api/v1/templates/t1')
            return patch();
        const one = /^\/api\/v1\/templates\/(t\d)$/.exec(url.pathname);
        if (one)
            return json({
                data: {
                    ...tpl(one[1]!, 'winter_sale', 'APPROVED'),
                    ...(extended ? more : {}),
                },
                meta,
            });
        switch (`${req.method} ${url.pathname}`) {
            case 'GET /api/v1/me':
                return json({
                    data: {
                        permissions,
                        user: userId ? { id: userId } : {},
                    },
                    meta,
                });
            case 'GET /api/v1/template-tags':
                return json({ data: tags, meta });
            case 'POST /api/v1/template-tags':
                return json(
                    {
                        data: {
                            id: 'g3',
                            name: 'Winter',
                            color: 'red',
                            template_count: 0,
                        },
                        meta,
                    },
                    201,
                );
            case 'GET /api/v1/templates/t1/usage':
                return json({ data: { ...plainUsage, ...usage }, meta });
            case 'GET /api/v1/templates/t1/timeline':
                return json({
                    data: [
                        {
                            type: 'edited',
                            at: '2026-12-02T10:00:00Z',
                            changed: ['body'],
                            by: { id: 'u1', name: 'Ada' },
                        },
                        { type: 'from_the_future', at: '2026-12-01T11:00:00Z' },
                        { type: 'submitted', at: '2026-12-01T10:00:00Z' },
                    ],
                    meta,
                });
            case 'GET /api/v1/templates/t1/stats':
                return json({
                    data: {
                        from: '2026-11-28T00:00:00Z',
                        to: '2026-12-28T00:00:00Z',
                        sent: 200,
                        delivered: 190,
                        read: 95,
                        replied: 19,
                        failed: 7,
                    },
                    meta,
                });
            case 'GET /api/v1/templates':
                return json({
                    data: [
                        {
                            ...tpl('t1', 'winter_sale', 'APPROVED'),
                            ...(extended
                                ? {
                                      tags: [tags[0]],
                                      newest_at: '2026-12-01T10:00:00Z',
                                      last_used_at: '2026-12-20T10:00:00Z',
                                  }
                                : {}),
                        },
                        tpl('t2', 'bad_one', 'REJECTED'),
                        {
                            ...tpl('t3', 'media_one', 'APPROVED', [
                                { type: 'HEADER', format: 'IMAGE' },
                                { type: 'BODY', text: 'Hi' },
                            ] as never),
                            ...(extended
                                ? { files, newest_at: '2026-12-10T10:00:00Z' }
                                : {}),
                        },
                    ],
                    meta,
                });
            case 'GET /api/v1/template-drafts':
                return json({
                    data: [
                        {
                            id: 'd1',
                            name: 'sector_welcome',
                            language: 'tr',
                            category: 'UTILITY',
                            components: [
                                { type: 'BODY', text: 'Hoş geldiniz' },
                            ],
                            source: 'sector:retail',
                            created_at: '2026-11-20T10:00:00Z',
                            updated_at: '2026-11-20T10:00:00Z',
                        },
                    ],
                    meta,
                });
            case 'GET /api/v1/channels/accounts':
                return json({ data: [{ id: ACC, name: 'Acme WA' }], meta });
            case 'GET /api/v1/settings/template-defaults':
                return json({
                    data: {
                        language: 'en_US',
                        category: 'UTILITY',
                        footer: 'Acme',
                    },
                    meta,
                });
            case 'POST /api/v1/templates':
                return json(
                    { data: tpl('t9', 'order_ready', 'PENDING'), meta },
                    201,
                );
            case 'POST /api/v1/template-drafts':
                return json(
                    {
                        data: {
                            id: 'd2',
                            name: 'order_ready',
                            language: 'en_US',
                            category: 'UTILITY',
                            components: [],
                            source: '',
                            created_at: '2026-11-29T10:00:00Z',
                            updated_at: '2026-11-29T10:00:00Z',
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

const workspace: Workspace = {
    id: WS,
    host: 'app.messora.tech',
    origin: 'https://app.messora.tech',
    name: 'Acme',
    tenantId: 't1',
    signedIn: true,
    addedAt: '2026-11-29T00:00:00Z',
};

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
                        initial={{ workspaces: [workspace], activeId: WS }}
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
    extended = true;
    userId = undefined;
    files = [];
    more = {};
    usage = {};
    permissions = ['templates.read', 'templates.manage', 'channels.read'];
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mockApi();
});
afterEach(() => jest.restoreAllMocks());

test('lists templates with status, drafts and filters on phones', async () => {
    mockWidth = 390;
    await render(wrap(<TemplatesScreen />));
    expect(await screen.findByText('winter_sale')).toBeTruthy();
    expect(screen.getByText('bad_one')).toBeTruthy();
    expect(screen.getAllByText('Rejected').length).toBeGreaterThan(0);
    expect(await screen.findByText('sector_welcome')).toBeTruthy();
    expect(screen.getByTestId('templates-new')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('templates-status-REJECTED'));
    await waitFor(() => expect(screen.queryByText('winter_sale')).toBeNull());
    expect(screen.getByText('bad_one')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('template-row-t2'));
    expect(mockPush).toHaveBeenCalledWith('/templates/t2');

    await fireEvent.press(screen.getByTestId('template-draft-d1'));
    expect(mockPush).toHaveBeenCalledWith({
        pathname: '/templates/new',
        params: { draft: 'd1' },
    });
});

test('a draft is deleted from its swipe action after confirmation', async () => {
    mockWidth = 390;
    const alert = jest
        .spyOn(Alert, 'alert')
        .mockImplementation((_t, _m, buttons) => buttons?.[1]?.onPress?.());
    await render(wrap(<TemplatesScreen />));
    const row = await screen.findByTestId('template-draft-d1');
    await fireEvent(row, 'accessibilityAction', {
        nativeEvent: { actionName: 'delete' },
    });
    expect(alert).toHaveBeenCalled();
    await waitFor(() =>
        expect(
            calls.some(
                (c) =>
                    c.method === 'DELETE' &&
                    c.url.pathname === '/api/v1/template-drafts/d1',
            ),
        ).toBe(true),
    );
});

test('a template opens with its preview, copy and delete', async () => {
    mockWidth = 390;
    const onCopy = jest.fn();
    await render(
        wrap(
            <TemplateDetail
                id="t1"
                header
                onDeleted={jest.fn()}
                onCopy={onCopy}
            />,
        ),
    );
    expect(await screen.findByTestId('template-preview')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('template-copy'));
    expect(onCopy).toHaveBeenCalledWith('t1');
    expect(screen.getByTestId('template-delete')).toBeTruthy();
});

test('the picker shows a template before it is taken, approved ones only', async () => {
    mockWidth = 390;
    const onPick = jest.fn();
    await render(
        wrap(<TemplatePicker visible onClose={jest.fn()} onPick={onPick} />),
    );
    // Approved templates first; the others behind their status.
    expect(await screen.findByTestId('template-pick-t1')).toBeTruthy();
    expect(screen.queryByTestId('template-pick-t2')).toBeNull();

    await tapInSheet('template-status-REJECTED');
    await tapInSheet('template-pick-t2');
    expect(await screen.findByTestId('template-not-approved')).toBeTruthy();
    expect(screen.getByText(/The format is not valid/)).toBeTruthy();
    expect(screen.queryByTestId('template-use')).toBeNull();

    await tapInSheet('sheet-back');
    await tapInSheet('template-status-APPROVED');
    await tapInSheet('template-pick-t1');
    await tapInSheet('template-use');
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 't1' }));
});

test('readers see no create button and no drafts', async () => {
    mockWidth = 390;
    permissions = ['templates.read'];
    await render(wrap(<TemplatesScreen />));
    expect(await screen.findByText('winter_sale')).toBeTruthy();
    expect(screen.queryByTestId('templates-new')).toBeNull();
    expect(screen.queryByText('sector_welcome')).toBeNull();
});

test('tablets show the template beside the list', async () => {
    mockWidth = 1194;
    await render(wrap(<TemplatesScreen />));
    expect(
        await screen.findByText('Select a template to see it.'),
    ).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('template-row-t1'));
    expect(mockPush).not.toHaveBeenCalled();
    expect(await screen.findByTestId('template-detail')).toBeTruthy();
    expect(screen.getByTestId('template-delete')).toBeTruthy();
});

test('the builder asks step by step and submits for review', async () => {
    mockWidth = 390;
    const done = jest.fn();
    await render(wrap(<TemplateBuilder onDone={done} />));
    // The language by its name, from the workspace's defaults.
    expect(await screen.findByText('English (US)')).toBeTruthy();

    // A step with something missing stays, and says what.
    await fireEvent.press(screen.getByTestId('builder-continue'));
    expect(await screen.findByTestId('builder-name-error')).toBeTruthy();
    await write('builder-name', 'Sipariş Hazır');
    expect(screen.getByText('Saved as siparis_hazir')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('builder-continue'));

    // The text, with a variable that brings its example.
    await write('builder-body', 'Hi, your order is ready ');
    await fireEvent.press(screen.getByTestId('builder-add-variable-name'));
    expect(await screen.findByTestId('builder-example-b-1')).toBeTruthy();
    expect(screen.getByTestId('builder-advice-edge')).toBeTruthy();
    await write('builder-example-b-1', 'Ayşe');
    await write('builder-body', 'Hi {{1}}, your order is ready');
    expect(screen.queryByTestId('builder-advice-edge')).toBeNull();
    expect(screen.getByTestId('builder-preview')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('builder-continue'));

    expect(await screen.findByTestId('builder-footer')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('builder-continue'));
    await fireEvent.press(await screen.findByTestId('builder-add-QUICK_REPLY'));
    await fireEvent.press(screen.getByTestId('builder-continue'));
    expect(
        await screen.findByTestId('builder-button-text-0-error'),
    ).toBeTruthy();
    await write('builder-button-text-0', 'Thanks');
    await fireEvent.press(screen.getByTestId('builder-continue'));

    await fireEvent.press(await screen.findByTestId('builder-send'));
    await waitFor(() => expect(done).toHaveBeenCalledWith('t9'));
    const post = calls.find(
        (c) => c.method === 'POST' && c.url.pathname === '/api/v1/templates',
    )!;
    expect(post.body).toEqual({
        account_id: ACC,
        name: 'siparis_hazir',
        language: 'en_US',
        category: 'UTILITY',
        parameter_format: 'POSITIONAL',
        components: [
            {
                type: 'BODY',
                text: 'Hi {{1}}, your order is ready',
                example: { body_text: [['Ayşe']] },
            },
            { type: 'FOOTER', text: 'Acme' },
            {
                type: 'BUTTONS',
                buttons: [{ type: 'QUICK_REPLY', text: 'Thanks' }],
            },
        ],
    });
});

test('the builder saves a draft, and asks before entries are lost', async () => {
    mockWidth = 390;
    const done = jest.fn();
    const alert = jest
        .spyOn(Alert, 'alert')
        .mockImplementation((_t, _m, buttons) => buttons?.[1]?.onPress?.());
    await render(wrap(<TemplateBuilder onDone={done} />));
    expect(await screen.findByTestId('builder-name')).toBeTruthy();
    expect(screen.queryByTestId('builder-back')).toBeNull();
    await write('builder-name', 'order_ready');
    expect(screen.getByTestId('builder-back')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('builder-save-draft'));
    await waitFor(() =>
        expect(
            calls.some(
                (c) =>
                    c.method === 'POST' &&
                    c.url.pathname === '/api/v1/template-drafts',
            ),
        ).toBe(true),
    );
    expect(await screen.findByText('Draft saved')).toBeTruthy();
    // Saved: nothing is lost by leaving.
    await waitFor(() =>
        expect(screen.queryByTestId('builder-back')).toBeNull(),
    );
    await write('builder-name', 'order_is_ready');
    await fireEvent.press(screen.getByTestId('builder-back'));
    expect(alert).toHaveBeenCalled();
    expect(done).toHaveBeenCalledWith();
});

test('the inbox sender asks for the header file of a media template', async () => {
    mockWidth = 390;
    const onSend = jest.fn();
    await render(
        wrap(
            <TemplateSheet
                visible
                onClose={jest.fn()}
                accountId={ACC}
                ws={workspace}
                onSend={onSend}
                initialTemplateId="t3"
            />,
        ),
    );
    expect(await screen.findByTestId('template-header-media')).toBeTruthy();
    expect(screen.getByText('Choose a photo')).toBeTruthy();
    expect(screen.queryByTestId('template-header-media-error')).toBeNull();
    // Sending without it says what is missing, at the field.
    await act(async () => {
        screen
            .getByTestId('template-send')
            .props.onClick?.({ nativeEvent: {} });
    });
    expect(
        await screen.findByTestId('template-header-media-error'),
    ).toBeTruthy();
    expect(onSend).not.toHaveBeenCalled();
});

test('the inbox sender has the template’s own file chosen', async () => {
    mockWidth = 390;
    files = [{ asset_id: 'as1', kind: 'image', name: 'winter.jpg' }];
    const onSend = jest.fn();
    await render(
        wrap(
            <TemplateSheet
                visible
                onClose={jest.fn()}
                accountId={ACC}
                ws={workspace}
                onSend={onSend}
                initialTemplateId="t3"
            />,
        ),
    );
    expect(await screen.findByText('winter.jpg')).toBeTruthy();
    await tapInSheet('template-send');
    expect(onSend).toHaveBeenCalledWith(
        expect.objectContaining({
            params: { header_media: { type: 'image', asset_id: 'as1' } },
        }),
    );
});

/** The cards' order, by their test ids. */
const order = (prefix: string) =>
    screen
        .getAllByTestId(new RegExp(`^${prefix}t\\d$`))
        .map((x) => x.props.testID.slice(prefix.length));

test('the choosers sort and filter; the order stays with the person', async () => {
    mockWidth = 390;
    userId = 'u1';
    const first = await render(
        wrap(<TemplatePicker visible onClose={jest.fn()} onPick={jest.fn()} />),
    );
    await screen.findByTestId('template-pick-t1');
    expect(order('template-pick-')).toEqual(['t3', 't1']);
    await tapInSheet('template-sort-used');
    expect(order('template-pick-')).toEqual(['t1', 't3']);
    // Only where the server says so.
    expect(screen.getByTestId('template-card-note')).toHaveTextContent(
        /^Last used: .*2026/,
    );
    // Only the tags the templates have.
    expect(screen.queryByTestId('template-tag-g2')).toBeNull();
    await tapInSheet('template-tag-g1');
    expect(order('template-pick-')).toEqual(['t1']);
    await tapInSheet('template-tag-g1');
    expect(order('template-pick-')).toEqual(['t1', 't3']);
    expect(await AsyncStorage.getItem('messora.templates.sort.u1')).toBe(
        'used',
    );
    await first.unmount();

    // The inbox's chooser has the same order, and marks what is searched.
    const inbox = await render(
        wrap(
            <TemplateSheet
                visible
                onClose={jest.fn()}
                accountId={ACC}
                ws={workspace}
                onSend={jest.fn()}
            />,
        ),
    );
    await screen.findAllByTestId('template-option');
    expect(screen.getByTestId('template-sort-used')).toHaveProp(
        'accessibilityState',
        { selected: true },
    );
    await act(async () => {
        await write('template-search', 'winter');
    });
    expect(screen.getAllByTestId('template-option')).toHaveLength(1);
    expect(screen.getAllByText('winter')[0]).toHaveStyle({
        backgroundColor: '#FFE08A',
    });
    await inbox.unmount();

    // Somebody else on this phone starts with the newest.
    userId = 'u2';
    await render(
        wrap(<TemplatePicker visible onClose={jest.fn()} onPick={jest.fn()} />),
    );
    await screen.findByTestId('template-pick-t1');
    expect(order('template-pick-')).toEqual(['t3', 't1']);
});

test('the choosers work with a server that knows no dates and tags', async () => {
    mockWidth = 390;
    extended = false;
    await render(
        wrap(<TemplatePicker visible onClose={jest.fn()} onPick={jest.fn()} />),
    );
    await screen.findByTestId('template-pick-t1');
    expect(order('template-pick-')).toEqual(['t3', 't1']);
    expect(screen.queryByTestId('template-tag-g1')).toBeNull();
    await tapInSheet('template-sort-used');
    expect(screen.queryByTestId('template-card-note')).toBeNull();
});

test('the list searches the texts, marks matches and shows tags', async () => {
    mockWidth = 390;
    await render(
        wrap(
            <TemplateList
                onSelect={jest.fn()}
                onOpenDraft={jest.fn()}
                query="winter body"
            />,
        ),
    );
    expect(await screen.findByTestId('template-row-t1')).toBeTruthy();
    expect(screen.queryByTestId('template-row-t2')).toBeNull();
    // Marked in the name and in the text.
    const marks = screen.getAllByText('winter');
    expect(marks).toHaveLength(2);
    for (const m of marks)
        expect(m).toHaveStyle({ backgroundColor: '#FFE08A' });
    expect(screen.getByText('Body')).toBeTruthy();
    expect(screen.getByText('Season')).toBeTruthy();
    expect(await screen.findByTestId('templates-tag')).toBeTruthy();
});

test('a template shows its tags, figures, uses and history', async () => {
    mockWidth = 390;
    more = {
        tags: [tags[0]],
        quality_score: 'YELLOW',
        quality_reasons: ['USER_REPORTS'],
        previous_category: 'UTILITY',
        submitted_by: { id: 'u1', name: 'Ada' },
        submitted_at: '2026-12-01T10:00:00Z',
        departments: [{ id: 'd1', name: 'Sales', color: 'blue' }],
    };
    usage = {
        automation_count: 1,
        automations: [{ id: 'x1', name: 'Welcome flow', active: true }],
        campaign_count: 3,
    };
    const onEdit = jest.fn();
    await render(
        wrap(
            <TemplateDetail
                id="t1"
                header
                onDeleted={jest.fn()}
                onEdit={onEdit}
            />,
        ),
    );
    expect(await screen.findByTestId('template-figures')).toBeTruthy();
    expect(screen.getByText('50%')).toBeTruthy();
    expect(screen.getByText('95 of 190')).toBeTruthy();
    expect(screen.getByText('Season')).toBeTruthy();
    expect(screen.getByText('Sales')).toBeTruthy();
    expect(screen.getByText(/User reports/)).toBeTruthy();
    expect(screen.getByTestId('template-category-news')).toBeTruthy();
    expect(await screen.findByText('Edited: text')).toBeTruthy();
    expect(screen.queryByText(/from_the_future/)).toBeNull();
    expect(await screen.findByText('3 campaigns')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('template-use-x1'));
    expect(mockPush).toHaveBeenCalledWith('/automations/x1');
    expect(screen.getByText(/Edits left at Meta: 1/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('template-edit'));
    expect(onEdit).toHaveBeenCalledWith('t1');
});

test('a server without the new endpoints shows the template as before', async () => {
    mockWidth = 390;
    extended = false;
    await render(
        wrap(
            <TemplateDetail
                id="t1"
                header
                onDeleted={jest.fn()}
                onCopy={jest.fn()}
                onEdit={jest.fn()}
            />,
        ),
    );
    expect(await screen.findByTestId('template-preview')).toBeTruthy();
    await waitFor(() =>
        expect(
            calls.filter((c) => NEW.test(c.url.pathname)).length,
        ).toBeGreaterThanOrEqual(4),
    );
    await act(async () => {
        await new Promise((r) => setTimeout(r, 50));
    });
    for (const id of [
        'template-tags',
        'template-figures',
        'template-usage',
        'template-timeline',
        'template-edit',
    ])
        expect(screen.queryByTestId(id)).toBeNull();
    expect(screen.getByTestId('template-copy')).toBeTruthy();
    expect(screen.getByTestId('template-delete')).toBeTruthy();

    await screen.unmount();
    await render(wrap(<TemplatesScreen />));
    expect(await screen.findByTestId('template-row-t1')).toBeTruthy();
    expect(screen.queryByTestId('templates-tag')).toBeNull();

    await screen.unmount();
    await render(wrap(<TemplateBuilder editId="t1" onDone={jest.fn()} />));
    expect(
        await screen.findByText('This template cannot be edited here.'),
    ).toBeTruthy();
});

test('readers see a template without any way to change it', async () => {
    mockWidth = 390;
    permissions = ['templates.read'];
    more = { tags: [tags[0]] };
    await render(
        wrap(
            <TemplateDetail
                id="t1"
                header
                onDeleted={jest.fn()}
                onEdit={jest.fn()}
            />,
        ),
    );
    expect(await screen.findByTestId('template-usage')).toBeTruthy();
    expect(screen.getByText('Season')).toBeTruthy();
    for (const id of [
        'template-tags-change',
        'template-edit',
        'template-copy',
        'template-delete',
    ])
        expect(screen.queryByTestId(id)).toBeNull();
});

test('tags are chosen, created and saved on a template', async () => {
    mockWidth = 390;
    more = { tags: [tags[0]] };
    await render(wrap(<TemplateDetail id="t1" onDeleted={jest.fn()} />));
    await fireEvent.press(await screen.findByTestId('template-tags-change'));
    await tapInSheet('template-tag-toggle-g2');
    await write('template-tag-search', 'Winter');
    await tapInSheet('template-tag-create');
    expect(await screen.findByTestId('template-tag-chip-g3')).toBeTruthy();
    await tapInSheet('template-tags-save');
    await waitFor(() =>
        expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({
            tag_ids: ['g1', 'g2', 'g3'],
        }),
    );
    expect(
        calls.find((c) => c.method === 'POST' && NEW.test(c.url.pathname))
            ?.body,
    ).toEqual({ name: 'Winter', color: 'red' });
});

/** Opens the editor of t1, changes its text and goes to the last step. */
async function editText(done: () => void, text: string) {
    await render(wrap(<TemplateBuilder editId="t1" onDone={done} />));
    expect(await screen.findByTestId('builder-fixed')).toBeTruthy();
    expect(screen.queryByTestId('builder-name')).toBeNull();
    expect(screen.queryByTestId('builder-category-UTILITY')).toBeNull();
    expect(screen.queryByTestId('builder-save-draft')).toBeNull();
    expect(screen.getByTestId('builder-edits-left')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('builder-continue'));
    await write('builder-body', text);
    for (let i = 0; i < 3; i++)
        await fireEvent.press(screen.getByTestId('builder-continue'));
    expect(await screen.findByTestId('builder-review-again')).toBeTruthy();
}

test('a submitted template is edited after a warning', async () => {
    mockWidth = 390;
    usage = {
        automation_count: 1,
        automations: [{ id: 'x1', name: 'Welcome flow', active: true }],
    };
    patch = () => json({ data: tpl('t1', 'winter_sale', 'PENDING'), meta: {} });
    const alert = jest
        .spyOn(Alert, 'alert')
        .mockImplementation((_t, _m, buttons) => buttons?.[1]?.onPress?.());
    const done = jest.fn();
    await editText(done, 'A better text');
    expect(screen.getByText(/Welcome flow/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('builder-send'));
    await waitFor(() => expect(done).toHaveBeenCalledWith('t1'));
    expect(alert.mock.calls[0]?.[1]).toMatch(/cannot be sent/);
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
        parameter_format: 'POSITIONAL',
        components: [{ type: 'BODY', text: 'A better text' }],
    });
});

test('an edit that needs approval says so; a refusal names the campaign', async () => {
    mockWidth = 390;
    permissions = ['templates.read', 'templates.create'];
    jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) =>
        buttons?.[1]?.onPress?.(),
    );
    const done = jest.fn();
    patch = () =>
        json(
            {
                error: {
                    code: 'TEMPLATE_IN_CAMPAIGN',
                    message: 'in use',
                    details: [
                        { field: 'c1', code: 'CAMPAIGN', message: 'Spring' },
                    ],
                },
                meta: {},
            },
            409,
        );
    await editText(done, 'A better text');
    await fireEvent.press(screen.getByTestId('builder-send'));
    expect(await screen.findByTestId('builder-failed')).toBeTruthy();
    expect(screen.getByText(/campaign uses it: Spring/)).toBeTruthy();
    expect(done).not.toHaveBeenCalled();

    patch = () =>
        json({ data: { id: 'r1', status: 'pending' }, meta: {} }, 202);
    await fireEvent.press(screen.getByTestId('builder-send'));
    await waitFor(() => expect(done).toHaveBeenCalledWith('t1'));
    expect(await screen.findByText(/Your company has to approve/)).toBeTruthy();
});

test('an unchanged or blocked template cannot be sent', async () => {
    mockWidth = 390;
    usage = {
        edit: {
            ...plainUsage.edit,
            allowed: false,
            reason: 'campaign',
            campaigns: [{ id: 'c1', name: 'Spring' }],
        },
    };
    await editText(jest.fn(), 'Body of winter_sale');
    expect(screen.getByTestId('builder-unchanged')).toBeTruthy();
    expect(screen.getByTestId('builder-blocked')).toBeTruthy();
    expect(screen.getByTestId('builder-send')).toBeDisabled();
});
