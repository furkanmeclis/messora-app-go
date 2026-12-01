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
import { AuditScreen } from '@/features/audit/audit-screen';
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
        navigate: mockPush,
        back: jest.fn(),
        replace: jest.fn(),
        canGoBack: () => true,
    }),
    // The native header: its search field is driven through the options.
    Stack: {
        Screen: ({ options }: { options?: unknown }) => {
            mockHeader = options;
            return null;
        },
    },
}));
let mockHeader: unknown;

/**
 * A tap inside a native sheet: in tests the sheet's host does not take
 * touches (pointerEvents none), so call the pressable's click handler.
 */
const tapInSheet = (el: { props: { onClick?: (e: object) => void } }) =>
    act(async () => el.props.onClick?.({ nativeEvent: {} }));
type SearchOptions = {
    headerSearchBarOptions: {
        onSearchButtonPress: (e: { nativeEvent: { text: string } }) => void;
        onCancelButtonPress: () => void;
    };
};

let mockWidth = 390;
jest.mock('@/design/layout', () => {
    const actual = jest.requireActual('@/design/layout');
    return {
        ...actual,
        useLayout: () => actual.layoutFor(mockWidth, 844),
    };
});

const WS = 'app.messora.tech~t1';

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

let calls: URL[] = [];

const entry = (id: string, action: string, actor: object) => ({
    id,
    occurred_at: '2026-11-29T08:00:00Z',
    action,
    actor,
    changes: { role: ['agent', 'manager'] },
    entity_type: 'user',
    entity_id: null,
    ip: '10.0.0.1',
    request_id: 'req-1',
});

function mockApi() {
    calls = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        calls.push(url);
        const meta = { request_id: 'r' };
        switch (url.pathname) {
            case '/api/v1/me':
                return json({
                    data: { permissions: ['audit.read'], user: {} },
                    meta,
                });
            case '/api/v1/audit-logs': {
                const action = url.searchParams.get('action');
                const actor = url.searchParams.get('actor_id');
                const all = [
                    entry('l1', 'user.updated', {
                        type: 'user',
                        id: 'u1',
                        name: 'Ayşe',
                    }),
                    entry('l2', 'campaign.started', {
                        type: 'user',
                        id: 'u2',
                        name: 'Mehmet',
                        via: 'assistant',
                    }),
                    entry('l3', 'job.retried', { type: 'system' }),
                ];
                const data = all.filter(
                    (e) =>
                        (!action || e.action === action) &&
                        (!actor || (e.actor as { id?: string }).id === actor),
                );
                return json({ data, meta: { ...meta, next_cursor: null } });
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
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mockApi();
});
afterEach(() => jest.restoreAllMocks());

test('lists entries, opens one and filters by its action', async () => {
    await render(wrap(<AuditScreen />));
    expect(await screen.findByText('user.updated')).toBeTruthy();
    expect(screen.getByText(/Mehmet · AI assistant/)).toBeTruthy();
    expect(screen.getByText(/^System ·/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('audit-l1'));
    expect(await screen.findByTestId('audit-sheet')).toBeTruthy();
    expect(screen.getByText('role: agent → manager')).toBeTruthy();
    await tapInSheet(screen.getByTestId('audit-filter-action'));
    await waitFor(() => expect(screen.queryByText('job.retried')).toBeNull());
    expect(
        calls.some((u) => u.searchParams.get('action') === 'user.updated'),
    ).toBe(true);
});

test('filters by person', async () => {
    await render(wrap(<AuditScreen />));
    await fireEvent.press(await screen.findByTestId('audit-actor-u2'));
    await waitFor(() => expect(screen.queryByText('user.updated')).toBeNull());
    expect(calls.some((u) => u.searchParams.get('actor_id') === 'u2')).toBe(
        true,
    );
    // The chip of the filtered person stays.
    expect(screen.getByTestId('audit-actor-u1')).toBeTruthy();
});

test('the header search filters by action; the chip clears it', async () => {
    await render(wrap(<AuditScreen />));
    expect(await screen.findByText('job.retried')).toBeTruthy();
    const search = (mockHeader as SearchOptions).headerSearchBarOptions;
    await act(() =>
        search.onSearchButtonPress({ nativeEvent: { text: 'job.retried' } }),
    );
    await waitFor(() => expect(screen.queryByText('user.updated')).toBeNull());
    expect(
        calls.some((u) => u.searchParams.get('action') === 'job.retried'),
    ).toBe(true);
    await fireEvent.press(screen.getByTestId('audit-clear-action'));
    expect(await screen.findByText('user.updated')).toBeTruthy();
});
