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
import { profileInput, type AIProfile } from '@/features/agents/api';
import {
    actionLabels,
    modelLabel,
    AgentDetail,
    AgentsScreen,
} from '@/features/agents/agents-screen';
import { ConversationAIModePicker } from '@/features/agents/conversation-ai';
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

// A presented native sheet renders its content in place (its real host
// window takes touches; the test renderer would see `pointerEvents: none`).
jest.mock('@expo/ui', () => {
    const actual = jest.requireActual('@expo/ui');
    const { View } = jest.requireActual('react-native');
    return {
        ...actual,
        BottomSheet: ({
            isPresented,
            children,
            testID,
        }: {
            isPresented: boolean;
            children: ReactNode;
            testID?: string;
        }) => (isPresented ? <View testID={testID}>{children}</View> : null),
    };
});

/** The instructions open in the Markdown editor over the screen. */
async function writeInstructions(text: string) {
    await fireEvent.press(screen.getByTestId('agent-instructions-input'));
    await fireEvent.changeText(
        await screen.findByTestId('agent-instructions-input-editor'),
        text,
    );
    await fireEvent.press(screen.getByTestId('md-done'));
}

let mockWidth = 1194;
jest.mock('@/design/layout', () => {
    const actual = jest.requireActual('@/design/layout');
    return {
        ...actual,
        useLayout: () => actual.layoutFor(mockWidth, 834),
    };
});

const WS = 'app.messora.tech~t1';
const meta = { request_id: 'r' };

const profile: AIProfile = {
    id: 'p1',
    name: 'Store assistant',
    lookups: [],
    phone_number_id: 'n1',
    phone_display: '+90 532 000 00 00',
    system_prompt: 'You are friendly.',
    provider_id: null,
    model: null,
    system_ai: true,
    auto_reply: true,
    handoff: {
        on_request: true,
        on_low_confidence: 0.4,
        on_no_answer: true,
        on_critical_intents: ['refund_request'],
        on_unauthorized_action: false,
        on_human_takeover: 'suggest',
    },
    data_collection: {
        enabled: true,
        fields: [],
        may_create_contact: true,
        may_update_fields: false,
    },
    allowed_actions: ['add_tag', 'automation:a1', 'automation:a2'],
    disclosure_mode: 'always_first_message',
    status: 'active',
    warnings: [],
    created_at: '2026-11-01T00:00:00Z',
    updated_at: '2026-11-01T00:00:00Z',
};

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

let perms: string[] = [];
let puts: { path: string; body: unknown }[] = [];

function mockApi() {
    puts = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        const key = `${req.method} ${url.pathname}`;
        if (req.method === 'PUT') {
            const body = JSON.parse(await req.text());
            puts.push({ path: url.pathname, body });
            if (url.pathname.endsWith('/ai-mode'))
                return body.mode === 'auto_reply'
                    ? json(
                          {
                              error: {
                                  code: 'AI_UNAVAILABLE',
                                  message: 'x',
                              },
                          },
                          409,
                      )
                    : json({
                          data: {
                              id: 'c1',
                              ai_mode: body.mode,
                              owner_type: 'human',
                          },
                          meta,
                      });
            return json({ data: { ...profile, ...body }, meta });
        }
        switch (key) {
            case 'GET /api/v1/me':
                return json({
                    data: {
                        permissions: perms,
                        user: {},
                        tenant: {
                            id: 't1',
                            slug: 'acme',
                            name: 'Acme',
                            plan: { features: ['ai_agents'] },
                        },
                    },
                    meta,
                });
            case 'GET /api/v1/ai/profiles':
                return json({ data: [profile], meta });
            case 'GET /api/v1/ai/profiles/p1':
                return json({ data: profile, meta });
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
    perms = ['ai.read', 'ai.manage'];
    mockPush.mockClear();
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mockApi();
});
afterEach(() => jest.restoreAllMocks());

test('the model line names Messora AI without a key of the company', () => {
    const label = (model: string | null, system_ai: boolean) =>
        modelLabel({ model, system_ai }, (k) => k);
    expect(label(null, true)).toBe('agents.systemAI');
    expect(label('stored-model', true)).toBe('agents.systemAI');
    expect(label(null, false)).toBe('agents.companyDefault');
    expect(label('own-model', false)).toBe('own-model');
});

test('the PUT body repeats the whole profile with the change', () => {
    const body = profileInput(profile, { system_prompt: 'New' });
    expect(body).toMatchObject({
        name: 'Store assistant',
        phone_number_id: 'n1',
        system_prompt: 'New',
        handoff: profile.handoff,
        status: 'active',
    });
    expect(Object.keys(body)).not.toContain('warnings');
    expect(Object.keys(body)).not.toContain('id');
    expect(actionLabels(profile.allowed_actions, (k) => k)).toEqual([
        'agents.actionKinds.add_tag',
        'agents.actionKinds.automation ×2',
    ]);
});

// Native (Expo UI) text renders as a plain element whose child is the
// string in its `text` prop; Testing Library's text queries only see
// React Native's Text.
const nativeText = (re: RegExp) =>
    screen.container.queryAll(
        (n) => typeof n.props.text === 'string' && re.test(n.props.text),
    );

test('tablets: opens an agent, edits its instructions and pauses it', async () => {
    mockWidth = 1194;
    await render(wrap(<AgentsScreen />));
    await fireEvent.press(await screen.findByTestId('agent-p1'));
    expect(await screen.findByText('You are friendly.')).toBeTruthy();
    expect(nativeText(/When confidence is below 40%/).length).toBeGreaterThan(
        0,
    );

    // The edit row shows once /me says the role may manage AI.
    await fireEvent(
        await screen.findByTestId('agent-instructions-edit'),
        'buttonPress',
    );
    await writeInstructions('Be brief.');
    // Beside the list, Save and Cancel are rows of the form.
    await fireEvent(
        screen.getByTestId('agent-instructions-save'),
        'buttonPress',
    );
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]!.path).toBe('/api/v1/ai/profiles/p1');
    expect(puts[0]!.body).toEqual(
        profileInput(profile, { system_prompt: 'Be brief.' }),
    );
    expect(await screen.findByText('Be brief.')).toBeTruthy();

    await fireEvent(screen.getByTestId('agent-status'), 'isOnChange', {
        nativeEvent: { isOn: false },
    });
    await waitFor(() => expect(puts).toHaveLength(2));
    expect(puts[1]!.body).toMatchObject({ status: 'paused' });
});

test('phones: Save and Cancel of the instructions sit in the header', async () => {
    mockWidth = 390;
    await render(wrap(<AgentDetail id="p1" native />));
    await fireEvent(
        await screen.findByTestId('agent-instructions-edit'),
        'buttonPress',
    );
    // No form rows for them: the header has the buttons.
    expect(screen.getAllByTestId('agent-instructions-save')).toHaveLength(1);
    await fireEvent.press(screen.getByTestId('agent-instructions-cancel'));
    expect(screen.queryByTestId('agent-instructions-input')).toBeNull();
    expect(puts).toHaveLength(0);
    await fireEvent(
        await screen.findByTestId('agent-instructions-edit'),
        'buttonPress',
    );
    await writeInstructions('Short answers.');
    await fireEvent.press(screen.getByTestId('agent-instructions-save'));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]!.body).toMatchObject({ system_prompt: 'Short answers.' });
});

test('phones push the agent screen', async () => {
    perms = ['ai.read'];
    mockWidth = 390;
    await render(wrap(<AgentsScreen />));
    await fireEvent.press(await screen.findByTestId('agent-p1'));
    expect(mockPush).toHaveBeenCalledWith('/agents/p1');
});

test('the conversation AI mode explains when AI cannot work there', async () => {
    const changed = jest.fn();
    await render(
        wrap(
            <ConversationAIModePicker
                conversationId="c1"
                mode="off"
                onChanged={changed}
            />,
        ),
    );
    await fireEvent.press(await screen.findByTestId('ai-mode-suggest'));
    await waitFor(() => expect(changed).toHaveBeenCalledWith('suggest'));
    expect(puts[0]).toEqual({
        path: '/api/v1/conversations/c1/ai-mode',
        body: { mode: 'suggest' },
    });
    await fireEvent.press(screen.getByTestId('ai-mode-auto_reply'));
    expect(
        await screen.findByText(/the number has no active profile/),
    ).toBeTruthy();
    expect(changed).toHaveBeenCalledTimes(1);
});
