import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import { AutomationsScreen } from '@/features/automations/automations-screen';
import { RunDetail } from '@/features/automations/run-detail';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui/kit';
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

let mockWidth = 390;
jest.mock('@/design/layout', () => {
    const actual = jest.requireActual('@/design/layout');
    return {
        ...actual,
        useLayout: () => actual.layoutFor(mockWidth, 844),
    };
});

const WS = 'app.messora.tech~t1';
const A1 = '019a8c2e-4f1b-7a02-9c3d-5e7a10000001';
const A2 = '019a8c2e-4f1b-7a02-9c3d-5e7a10000002';

const automation = (id: string, name: string, active: boolean) => ({
    id,
    name,
    description: '',
    active,
    trigger_type: 'message_received',
    trigger: { match: 'contains', keywords: ['kargo'] },
    steps: [
        { id: 's1', type: 'reply', text: 'Tracking link' },
        { id: 's2', type: 'add_tag', tag: 'order' },
    ],
    layout: {},
    setup: [],
    version: 1,
    run_count: 12,
    last_run_at: null,
    preset: null,
    created_at: '2026-11-01T00:00:00Z',
    updated_at: '2026-11-01T00:00:00Z',
});

const run = (id: string, status: string) => ({
    id,
    automation_id: A1,
    status,
    phone: '+905321234567',
    event: {},
    visited: ['s1'],
    error_code: status === 'failed' ? 'ai_error' : null,
    error: null,
    steps: [
        {
            pc: 0,
            action: 'reply',
            outcome: status === 'failed' ? 'failed' : 'ok',
            detail: {},
            created_at: '2026-11-28T10:00:00Z',
        },
    ],
    created_at: '2026-11-28T10:00:00Z',
    updated_at: '2026-11-28T10:00:00Z',
});

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

let patches: { path: string; body: unknown }[] = [];

function mockApi(perms: string[]) {
    patches = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        const meta = { request_id: 'r' };
        const p = url.pathname.replace('/api/v1', '');
        if (req.method === 'PATCH') {
            const body = await req.json();
            patches.push({ path: p, body });
            return json({
                data: { ...automation(A1, 'Order status', false), ...body },
                meta,
            });
        }
        if (p === '/me')
            return json({ data: { permissions: perms, user: {} }, meta });
        if (p === '/automations')
            return json({
                data: [
                    automation(A1, 'Order status', false),
                    automation(A2, 'Welcome', true),
                ],
                meta,
            });
        if (p === `/automations/${A1}`)
            return json({ data: automation(A1, 'Order status', false), meta });
        if (p === `/automations/${A1}/runs`)
            return json({
                data: [run('r1', 'completed'), run('r2', 'failed')],
                meta,
            });
        if (p === '/automation-runs/r2')
            return json({ data: run('r2', 'failed'), meta });
        return json({ data: [], meta });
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
});
afterEach(() => jest.restoreAllMocks());

test('lists automations and turns one on with PATCH {active}', async () => {
    mockWidth = 390;
    mockApi(['automations.read', 'automations.manage']);
    await render(wrap(<AutomationsScreen />));
    expect(await screen.findByText('Order status')).toBeTruthy();
    expect(screen.getByText('Welcome')).toBeTruthy();
    const sw = await screen.findByTestId(`automation-switch-${A1}`);
    await fireEvent(sw, 'valueChange', true);
    await waitFor(() => expect(patches).toHaveLength(1));
    expect(patches[0]).toEqual({
        path: `/automations/${A1}`,
        body: { active: true },
    });
    expect(await screen.findByText('Order status is on.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`automation-row-${A1}`));
    expect(mockPush).toHaveBeenCalledWith(`/automations/${A1}`);
});

test('read-only members see the state, not a switch', async () => {
    mockWidth = 390;
    mockApi(['automations.read']);
    await render(wrap(<AutomationsScreen />));
    expect(await screen.findByText('Order status')).toBeTruthy();
    await waitFor(() =>
        expect(screen.queryByTestId(`automation-switch-${A1}`)).toBeNull(),
    );
    expect(screen.getAllByText('Off').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('automations-presets')).toBeNull();
});

test('tablets: the flow, the read-only note and the failures tab', async () => {
    mockWidth = 1194;
    mockApi(['automations.read']);
    await render(wrap(<AutomationsScreen />));
    await fireEvent.press(await screen.findByTestId(`automation-row-${A1}`));
    expect(mockPush).not.toHaveBeenCalled();
    // The steps in words first, the drawing on request.
    expect(
        await screen.findByLabelText('When, Message received, Contains: kargo'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Then, Reply, Tracking link')).toBeTruthy();
    expect(screen.getByTestId('automations-readonly-note')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('flow-view'));
    expect(await screen.findByTestId('automation-canvas')).toBeTruthy();
    // The nodes are hidden from screen readers (the canvas has one label).
    expect(
        screen.getByTestId('flow-node-s1', { includeHiddenElements: true }),
    ).toBeTruthy();
    // The canvas reads as one label for screen readers.
    expect(
        screen.getByLabelText(/Flow of Order status\. When: Message received/),
    ).toBeTruthy();

    await fireEvent(screen.getByTestId('automation-tabs'), 'selectionChange', {
        nativeEvent: { selection: 1 },
    });
    expect(await screen.findByTestId('run-row-r1')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('runs-failed-only'));
    expect(await screen.findByTestId('automation-failures')).toBeTruthy();
    expect(await screen.findByTestId('run-row-r2')).toBeTruthy();
    expect(screen.queryByTestId('run-row-r1')).toBeNull();
    await fireEvent.press(screen.getByTestId('run-row-r2'));
    expect(mockPush).toHaveBeenCalledWith('/automations/runs/r2');
});

test('a failed run shows its reason, path and steps', async () => {
    mockWidth = 390;
    mockApi(['automations.read']);
    await render(wrap(<RunDetail id="r2" />));
    expect(await screen.findByText('The AI request failed.')).toBeTruthy();
    // What ran and what was not reached, in words.
    expect(
        await screen.findByLabelText('Then, Reply, Tracking link, Ran'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Add tag, order, Not reached')).toBeTruthy();
    expect(screen.getByTestId('run-step-0')).toBeTruthy();
});
