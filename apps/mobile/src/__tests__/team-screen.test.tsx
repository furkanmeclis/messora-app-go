import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import { TeamScreen } from '@/features/team/team-screen';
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
    // The native header: render its buttons inline.
    Stack: {
        Screen: ({
            options,
        }: {
            options?: { headerRight?: () => ReactNode };
        }) => options?.headerRight?.() ?? null,
    },
}));

/**
 * Inside a native sheet: in tests the sheet's host takes no touches
 * (pointerEvents none), so call the handlers directly.
 */
type Host = { props: Record<string, ((...a: unknown[]) => void) | undefined> };
const tapInSheet = (el: Host) =>
    act(async () => el.props.onClick?.({ nativeEvent: {} }));
const typeInSheet = (el: Host, text: string) =>
    act(async () => el.props.onChangeText?.(text));

/** Picks a segment of the native segmented control. */
const pickSegment = (index: number) =>
    fireEvent(screen.getByTestId('team-tabs'), 'change', {
        nativeEvent: { selectedSegmentIndex: index },
    });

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

const member = (id: string, name: string, role: string, extra = {}) => ({
    id,
    name,
    email: `${id}@acme.test`,
    status: 'active',
    role: { key: role, name: role[0]!.toUpperCase() + role.slice(1) },
    mfa_enabled: true,
    locale: 'en',
    timezone: 'Europe/Istanbul',
    created_at: '2026-01-01T00:00:00Z',
    last_login_at: '2026-11-29T08:00:00Z',
    ...extra,
});

let calls: Request[] = [];
let permissions: string[] = ['users.manage'];
let role = 'admin';

function mockApi() {
    calls = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        calls.push(req);
        const url = new URL(req.url);
        const meta = { request_id: 'r' };
        switch (`${req.method} ${url.pathname}`) {
            case 'GET /api/v1/me':
                return json({
                    data: {
                        permissions,
                        user: member('u1', 'Furkan Demir', role),
                    },
                    meta,
                });
            case 'GET /api/v1/users':
                return json({
                    data: [
                        member('u2', 'Zeynep Kaya', 'agent', {
                            last_login_at: null,
                        }),
                        member('u1', 'Furkan Demir', role),
                    ],
                    meta,
                });
            case 'GET /api/v1/invitations':
                return json({
                    data: [
                        {
                            id: 'i1',
                            email: 'new@acme.test',
                            role: { key: 'agent', name: 'Agent' },
                            created_at: '2026-11-28T00:00:00Z',
                            expires_at: '2026-12-05T00:00:00Z',
                            status: 'pending',
                        },
                    ],
                    meta,
                });
            case 'GET /api/v1/roles':
                return json({
                    data: {
                        roles: [
                            {
                                key: 'agent',
                                name: 'Agent',
                                rank: 3,
                                permissions: ['conversations.read'],
                            },
                        ],
                        permissions: [
                            {
                                key: 'conversations.read',
                                module: 'conversations',
                                description: 'Read conversations',
                            },
                            {
                                key: 'users.manage',
                                module: 'users',
                                description: 'Manage users',
                            },
                        ],
                    },
                    meta,
                });
            case 'POST /api/v1/invitations':
                return json(
                    {
                        data: {
                            invitation: {
                                id: 'i2',
                                email: 'ali@acme.test',
                                role: { key: 'manager', name: 'Manager' },
                                created_at: '',
                                expires_at: '',
                                status: 'pending',
                            },
                            accept_url: 'https://app.messora.tech/invite/x',
                            email_sent: false,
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
    permissions = ['users.manage'];
    role = 'admin';
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mockApi();
});
afterEach(() => jest.restoreAllMocks());

test('lists members with role and last sign-in, and opens a member', async () => {
    await render(wrap(<TeamScreen />));
    expect(await screen.findByText('Furkan Demir (You)')).toBeTruthy();
    expect(screen.getByText('Zeynep Kaya')).toBeTruthy();
    expect(screen.getByText(/Never signed in/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('member-u2'));
    expect(await screen.findByTestId('member-sheet')).toBeTruthy();
});

test('invites a member and shows the link when e-mail is off', async () => {
    await render(wrap(<TeamScreen />));
    await fireEvent.press(await screen.findByTestId('team-invite'));
    // An admin cannot invite owners.
    expect(screen.queryByTestId('invite-role-owner')).toBeNull();
    await typeInSheet(screen.getByTestId('invite-email'), 'ali@acme.test');
    await tapInSheet(screen.getByTestId('invite-role-manager'));
    await tapInSheet(screen.getByTestId('invite-send'));
    expect(await screen.findByTestId('invite-done')).toBeTruthy();
    expect(screen.getByText('https://app.messora.tech/invite/x')).toBeTruthy();
    const post = calls.find((r) => r.method === 'POST')!;
    expect(await post.clone().json()).toEqual({
        email: 'ali@acme.test',
        role: 'manager',
    });
});

test('shows invitations and roles', async () => {
    await render(wrap(<TeamScreen />));
    await screen.findByText('Zeynep Kaya');
    await pickSegment(1);
    expect(await screen.findByText('new@acme.test')).toBeTruthy();
    await pickSegment(2);
    expect(await screen.findByTestId('role-agent')).toBeTruthy();
    expect(screen.getByText('1 of 2 permissions')).toBeTruthy();
    // A role opens to its permissions.
    await fireEvent.press(screen.getByTestId('role-toggle-agent'));
    expect(
        screen.getByTestId('role-toggle-agent').props.accessibilityState,
    ).toMatchObject({ expanded: true });
});

test('members without users.manage see their own role only', async () => {
    permissions = ['conversations.read'];
    role = 'agent';
    await render(wrap(<TeamScreen />));
    expect(await screen.findByTestId('team-hidden')).toBeTruthy();
    expect(screen.queryByTestId('team-invite')).toBeNull();
    expect(calls.some((r) => r.url.endsWith('/users'))).toBe(false);
});
