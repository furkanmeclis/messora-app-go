import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import { AutoRepliesSection } from '@/features/settings/auto-replies';
import { I18nProvider } from '@/i18n/i18n';
import { Form, ToastProvider } from '@/ui/kit';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { WorkspaceProvider } from '@/workspace/workspaces';

const WS = 'acme.messora.tech~t1';
const none = {
    unread: false,
    notifications: false,
    campaign: false,
    automation: false,
    tag_id: null,
};
let stored: Record<string, unknown> = {};
let puts: Record<string, unknown>[] = [];
let status = 200;

beforeEach(async () => {
    await writeSession(WS, {
        origin: 'https://acme.messora.tech',
        accessToken: 'msa_test',
    });
    puts = [];
    status = 200;
    stored = {
        mode: 'label',
        detection: { min_signals: 2 },
        effects: none,
        ai: { enabled: false, monthly_limit: 500 },
        overridden: false,
        overridden_numbers: ['p1'],
        default_phrases: [],
        ai_used: 0,
        ai_available: false,
    };
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        if (req.method === 'PUT') {
            const body = JSON.parse(await req.text());
            puts.push(body);
            stored = { ...stored, ...body };
        }
        return new Response(
            JSON.stringify(
                status === 200
                    ? { data: stored, meta: { request_id: 'r' } }
                    : { error: { code: 'NOT_FOUND', message: 'x' } },
            ),
            { status, headers: { 'Content-Type': 'application/json' } },
        );
    });
});
afterEach(() => jest.restoreAllMocks());

const show = (editable: boolean) =>
    render(
        <SafeAreaProvider
            initialMetrics={{
                frame: { x: 0, y: 0, width: 390, height: 844 },
                insets: { top: 0, left: 0, right: 0, bottom: 0 },
            }}
        >
            <PreferencesProvider initial={defaultPreferences}>
                <QueryClientProvider
                    client={
                        new QueryClient({
                            defaultOptions: {
                                queries: { retry: false, gcTime: Infinity },
                                mutations: { gcTime: Infinity },
                            },
                        })
                    }
                >
                    <WorkspaceProvider
                        initial={{
                            workspaces: [
                                {
                                    id: WS,
                                    host: 'acme.messora.tech',
                                    origin: 'https://acme.messora.tech',
                                    name: 'Acme',
                                    tenantId: 't1',
                                    user: {
                                        id: 'u1',
                                        name: 'Ayşe Yılmaz',
                                        email: 'ayse@example.com',
                                    },
                                    signedIn: true,
                                    addedAt: '2026-11-29T00:00:00Z',
                                },
                            ],
                            activeId: WS,
                        }}
                    >
                        <ThemeProvider>
                            <I18nProvider>
                                <ToastProvider>
                                    <Form>
                                        <AutoRepliesSection
                                            editable={editable}
                                        />
                                    </Form>
                                </ToastProvider>
                            </I18nProvider>
                        </ThemeProvider>
                    </WorkspaceProvider>
                </QueryClientProvider>
            </PreferencesProvider>
        </SafeAreaProvider>,
    );

test('the mode changes and everything else stays as it was', async () => {
    await show(true);
    await waitFor(() =>
        expect(screen.getByTestId('auto-replies-off')).toBeTruthy(),
    );
    await fireEvent.press(screen.getByTestId('auto-replies-off'));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toEqual({
        mode: 'off',
        detection: { min_signals: 2 },
        effects: none,
    });
});

test('effects cannot be applied before one is chosen in the panel', async () => {
    await show(true);
    await waitFor(() =>
        expect(screen.getByTestId('auto-replies-apply')).toBeTruthy(),
    );
    await fireEvent.press(screen.getByTestId('auto-replies-apply'));
    expect(puts).toHaveLength(0);
});

test('without the permission the mode is only shown', async () => {
    await show(false);
    await waitFor(() =>
        expect(screen.getByTestId('auto-replies-mode')).toBeTruthy(),
    );
    expect(screen.queryByTestId('auto-replies-off')).toBeNull();
});

test('a server without the feature shows nothing', async () => {
    status = 404;
    await show(true);
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    expect(screen.queryByTestId('auto-replies-off')).toBeNull();
});
