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
        const one = /^\/api\/v1\/templates\/(t\d)$/.exec(url.pathname);
        if (one)
            return json({
                data: tpl(one[1]!, 'winter_sale', 'APPROVED'),
                meta,
            });
        switch (`${req.method} ${url.pathname}`) {
            case 'GET /api/v1/me':
                return json({ data: { permissions, user: {} }, meta });
            case 'GET /api/v1/templates':
                return json({
                    data: [
                        tpl('t1', 'winter_sale', 'APPROVED'),
                        tpl('t2', 'bad_one', 'REJECTED'),
                        tpl('t3', 'media_one', 'APPROVED', [
                            { type: 'HEADER', format: 'IMAGE' },
                            { type: 'BODY', text: 'Hi' },
                        ] as never),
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
    expect(screen.getByText('Choose the header file')).toBeTruthy();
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
