import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Alert, type AlertButton } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { writeSession } from '@/auth/token-store';
import { ThemeProvider } from '@/design/theme';
import {
    canRestore,
    itemStatus,
    metaList,
    metaTemplatesOf,
    needsRestore,
    type InstalledItem,
    type UninstallResult,
} from '@/features/market/api';
import { ExtensionDetailScreen } from '@/features/market/extension-detail';
import {
    OfferPill,
    canInstall,
    offerPrice,
    offerTrial,
} from '@/features/market/parts';
import { MarketScreen } from '@/features/market/market-screen';
import { uninstallSummary } from '@/features/market/installed';
import { I18nProvider } from '@/i18n/i18n';
import { dictionaries } from '@/i18n/messages';
import { createTranslator } from '@/i18n/translate';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { ToastProvider } from '@/ui/kit';
import { WorkspaceProvider } from '@/workspace/workspaces';

// The detail screen's previews show template media (native players).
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

jest.mock('expo-router', () => ({
    useRouter: () => ({ push: jest.fn() }),
    Stack: { Screen: () => null },
}));

const WS = 'app.messora.tech~t1';

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

const meta = {
    id: 'm1',
    name: 'order_shipped',
    language: 'tr',
    status: 'APPROVED',
};

const item = (extra: Partial<InstalledItem>): InstalledItem => ({
    kind: 'tag',
    key: 'k',
    name: 'Item',
    item_id: '00000000-0000-0000-0000-000000000001',
    created: true,
    exists: true,
    state: 'present',
    modified: false,
    active: false,
    ...extra,
});

const items: InstalledItem[] = [
    item({ kind: 'tag', key: 'vip', name: 'VIP' }),
    item({
        kind: 'template_draft',
        key: 'shipped',
        name: 'order_shipped',
        exists: false,
        state: 'submitted',
        meta_templates: [meta],
    }),
    item({
        kind: 'template_draft',
        key: 'welcome',
        name: 'welcome',
        modified: true,
    }),
    item({
        kind: 'automation',
        key: 'notify',
        name: 'Notify on ship',
        active: true,
    }),
    item({
        kind: 'automation',
        key: 'thanks',
        name: 'Say thanks',
        exists: false,
        state: 'missing',
    }),
];

const privacy = {
    flows: [],
    not_done: [],
    responsibility: 'You',
    role: 'Processor',
    stored: [],
    subprocessor: false,
    text_hash: 'h',
    version: 3,
};

type OfferState = 'included' | 'purchasable' | 'hidden' | 'owned';
const offer = (state: OfferState) => ({
    state,
    included_in: ['pro'],
    requires: [],
    package: null,
    ...(state === 'purchasable'
        ? {
              price: {
                  model: 'subscription',
                  currency: 'TRY',
                  month: '100.00',
                  year: '1000.00',
              },
              trial_available: true,
              trial_days: 14,
          }
        : {}),
});

const detail = (installed: boolean, state: OfferState = 'included') => ({
    key: 'orders',
    name: 'Order pack',
    kind: 'content',
    version: '1.0.0',
    free: true,
    featured: false,
    categories: [],
    summary: '',
    description: '',
    guide: 'Use it.',
    icon_svg: '',
    installed,
    offer: offer(state),
    workspace_language: 'tr',
    items: [
        { kind: 'tag', key: 'vip', name: 'VIP' },
        { kind: 'automation', key: 'notify', name: 'Notify on ship' },
    ],
    installation: installed
        ? {
              key: 'orders',
              name: 'Order pack',
              icon_svg: '',
              installed_at: '2026-12-01T00:00:00Z',
              items,
              language: 'de',
              version: '1.0.0',
          }
        : null,
    privacy,
});

let installed = true;
// Package members listed with offer.package = 'orders' (none by default).
let members: string[] = [];
let offerState: OfferState = 'included';
let calls: { method: string; path: string; search: string; body: string }[] =
    [];

function mockApi() {
    calls = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const req = input as Request;
        const url = new URL(req.url);
        const body = req.method === 'GET' ? '' : await req.clone().text();
        calls.push({
            method: req.method,
            path: url.pathname,
            search: url.search,
            body,
        });
        const m = { request_id: 'r' };
        const base = '/api/v1/extensions/orders';
        const member = members.find(
            (k) => url.pathname === `/api/v1/extensions/${k}`,
        );
        if (req.method === 'GET' && member)
            return json({
                data: {
                    ...detail(false),
                    key: member,
                    name: `Member ${member}`,
                    offer: { ...offer('included'), package: 'orders' },
                    privacy: {
                        ...privacy,
                        version: 7,
                        role: `Role of ${member}`,
                        not_done: [`Never for ${member}`],
                    },
                },
                meta: m,
            });
        switch (`${req.method} ${url.pathname}`) {
            case `GET ${base}`:
                return json({ data: detail(installed, offerState), meta: m });
            case 'GET /api/v1/extensions': {
                const { installation: _i, ...row } = detail(false);
                return json({
                    data: [
                        ...(
                            [
                                'included',
                                'purchasable',
                                'hidden',
                                'owned',
                            ] as const
                        ).map((st) => ({
                            ...row,
                            key: `ext-${st}`,
                            name: `Pack ${st}`,
                            offer: offer(st),
                        })),
                        ...members.map((k) => ({
                            ...row,
                            key: k,
                            name: `Member ${k}`,
                            offer: { ...offer('included'), package: 'orders' },
                        })),
                    ],
                    meta: m,
                });
            }
            case `POST ${base}/installation`:
            case `POST ${base}/installation/restore`:
                return json({ data: detail(true).installation, meta: m });
            case `DELETE ${base}/installation`:
                return json({
                    data: {
                        removed: [items[0]],
                        kept: [{ item: items[3], reason: 'enabled' }],
                        meta_deleted: [meta],
                        meta_failed: [],
                    },
                    meta: m,
                });
            default:
                return json({ data: [], meta: m });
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

/** Alerts answer with the button of the given text (or the last one). */
function answerAlerts(
    pick: (buttons: AlertButton[]) => AlertButton | undefined,
) {
    return jest
        .spyOn(Alert, 'alert')
        .mockImplementation((_t, _b, buttons) =>
            pick(buttons ?? [])?.onPress?.(),
        );
}

beforeEach(async () => {
    installed = true;
    members = [];
    offerState = 'included';
    await writeSession(WS, {
        origin: 'https://app.messora.tech',
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    mockApi();
});
afterEach(() => jest.restoreAllMocks());

test('item status, restore candidates and Meta templates', () => {
    expect(items.map(itemStatus)).toEqual([
        'present',
        'submitted',
        'modified',
        'active',
        'missing',
    ]);
    // Without the automation switched on it is simply in the workspace.
    expect(itemStatus(item({ kind: 'tag', active: true }))).toBe('present');
    expect(canRestore(items[0]!)).toBe(false);
    expect(needsRestore(items).map((i) => i.key)).toEqual([
        'shipped',
        'welcome',
        'thanks',
    ]);
    expect(metaTemplatesOf([...items, items[1]!])).toEqual([meta]);
    expect(
        metaList([
            meta,
            { ...meta, id: 'm2', language: 'en', status: 'PENDING' },
        ]),
    ).toBe('tr · approved, en · pending');
});

test('the uninstall summary lists removed, Meta and kept items', () => {
    const t = createTranslator(dictionaries.en, 'en');
    const base: UninstallResult = {
        removed: [items[0]!],
        kept: [],
        meta_deleted: [],
        meta_failed: [],
    };
    // Only removed: a toast says enough.
    expect(uninstallSummary(base, t)).toBe('');
    expect(
        uninstallSummary(
            {
                removed: [],
                kept: [{ item: items[3]!, reason: 'enabled' }],
                meta_deleted: [meta],
                meta_failed: [
                    {
                        template: { ...meta, id: 'm2', language: 'en' },
                        message: 'in use',
                    },
                ],
            },
            t,
        ),
    ).toBe(
        [
            'Nothing was removed.',
            '',
            'Deleted at Meta',
            '• order_shipped (tr)',
            '',
            'Meta did not delete these; they stay:',
            '• order_shipped (en): in use',
            '',
            'Kept in the workspace',
            '• Notify on ship: the automation is switched on',
        ].join('\n'),
    );
});

test('shows each installed item with its real state and the Meta templates', async () => {
    await render(wrap(<ExtensionDetailScreen extensionKey="orders" />));
    expect(
        await screen.findByTestId('installed-item-vip-present'),
    ).toBeTruthy();
    expect(screen.getByTestId('installed-item-shipped-submitted')).toBeTruthy();
    expect(screen.getByTestId('installed-item-welcome-modified')).toBeTruthy();
    expect(screen.getByTestId('installed-item-notify-active')).toBeTruthy();
    expect(screen.getByTestId('installed-item-thanks-missing')).toBeTruthy();
    expect(screen.getByText('Submitted to Meta')).toBeTruthy();
    expect(screen.getByText('Deleted')).toBeTruthy();
    expect(screen.getByText('Edited')).toBeTruthy();
    expect(screen.getByText('On')).toBeTruthy();
    // The installation's content language.
    expect(screen.getByTestId('extension-language')).toBeTruthy();
    expect(screen.queryByText('Removed')).toBeNull();
});

test('restores one item, or all, after confirming', async () => {
    const alert = answerAlerts((b) => b.find((x) => x.style !== 'cancel'));
    await render(wrap(<ExtensionDetailScreen extensionKey="orders" />));
    await fireEvent(
        await screen.findByTestId('installed-item-welcome'),
        'buttonPress',
    );
    expect(alert).toHaveBeenCalledWith(
        'Restore “welcome”?',
        expect.stringContaining(
            'Your changes to these are overwritten:\n• welcome',
        ),
        expect.any(Array),
    );
    expect(alert.mock.calls[0]![1]).toContain('in Deutsch');
    await waitFor(() =>
        expect(calls.filter((c) => c.path.endsWith('/restore'))).toHaveLength(
            1,
        ),
    );
    expect(
        JSON.parse(calls.find((c) => c.path.endsWith('/restore'))!.body),
    ).toEqual({ items: [{ kind: 'template_draft', key: 'welcome' }] });

    // A tag cannot be restored: tapping it does nothing.
    await fireEvent(screen.getByTestId('installed-item-vip'), 'buttonPress');
    expect(alert).toHaveBeenCalledTimes(1);

    await fireEvent(screen.getByTestId('extension-restore-all'), 'buttonPress');
    expect(alert).toHaveBeenLastCalledWith(
        'Restore 3 items?',
        expect.any(String),
        expect.any(Array),
    );
    await waitFor(() =>
        expect(calls.filter((c) => c.path.endsWith('/restore'))).toHaveLength(
            2,
        ),
    );
    expect(
        JSON.parse(calls.filter((c) => c.path.endsWith('/restore'))[1]!.body),
    ).toEqual({});
});

test('removes and deletes the templates at Meta after two confirmations', async () => {
    const alert = answerAlerts((b) =>
        b.find((x) => x.text === 'Remove and delete at Meta'),
    );
    await render(wrap(<ExtensionDetailScreen extensionKey="orders" />));
    await fireEvent(
        await screen.findByTestId('extension-uninstall'),
        'buttonPress',
    );
    expect(alert.mock.calls[1]![1]).toContain('• order_shipped (tr, approved)');
    expect(alert.mock.calls[1]![1]).toContain('This cannot be undone');
    await waitFor(() =>
        expect(calls.some((c) => c.method === 'DELETE')).toBe(true),
    );
    expect(calls.find((c) => c.method === 'DELETE')!.search).toBe(
        '?delete_meta_templates=true',
    );
    await waitFor(() =>
        expect(alert).toHaveBeenLastCalledWith(
            'Order pack removed.',
            expect.stringContaining('Deleted at Meta\n• order_shipped (tr)'),
        ),
    );
});

test('a plain removal keeps the Meta templates', async () => {
    answerAlerts((b) => b.find((x) => x.text === 'Remove'));
    await render(wrap(<ExtensionDetailScreen extensionKey="orders" />));
    await fireEvent(
        await screen.findByTestId('extension-uninstall'),
        'buttonPress',
    );
    await waitFor(() =>
        expect(calls.some((c) => c.method === 'DELETE')).toBe(true),
    );
    expect(calls.find((c) => c.method === 'DELETE')!.search).toBe('');
});

test('installs in the workspace language by default', async () => {
    installed = false;
    await render(wrap(<ExtensionDetailScreen extensionKey="orders" />));
    expect(
        await screen.findByTestId('extension-content-language'),
    ).toBeTruthy();
    await fireEvent(
        screen.getByTestId('extension-accept-privacy'),
        'valueChange',
        true,
    );
    await fireEvent(screen.getByTestId('extension-install'), 'buttonPress');
    await waitFor(() =>
        expect(calls.some((c) => c.method === 'POST')).toBe(true),
    );
    expect(JSON.parse(calls.find((c) => c.method === 'POST')!.body)).toEqual({
        accept_privacy: true,
        privacy_version: 3,
        lang: 'en',
        content_language: 'tr',
    });
});

test('a purchasable extension has no buy or install control, no link', async () => {
    installed = false;
    offerState = 'purchasable';
    await render(wrap(<ExtensionDetailScreen extensionKey="orders" />));
    expect(await screen.findByTestId('extension-web-only')).toBeTruthy();
    expect(screen.getByText('Use the web panel to buy')).toBeTruthy();
    expect(screen.getByText('Available to buy')).toBeTruthy();
    expect(screen.getByTestId('extension-price')).toBeTruthy();
    expect(screen.getByText('Try: 14 days')).toBeTruthy();
    expect(screen.queryByTestId('extension-install')).toBeNull();
    expect(screen.queryByTestId('extension-accept-privacy')).toBeNull();
    // Nothing on the screen is a link or carries a URL.
    expect(JSON.stringify(screen.toJSON())).not.toMatch(
        /https?:(?!\/\/www\.w3\.org)|href|Linking|purchase|\/buy/i,
    );
    expect(calls.some((c) => /purchase|trial/.test(c.path))).toBe(false);
});

test('a hidden extension says it is on a higher plan and cannot install', async () => {
    installed = false;
    offerState = 'hidden';
    await render(wrap(<ExtensionDetailScreen extensionKey="orders" />));
    expect(await screen.findByTestId('extension-web-only')).toBeTruthy();
    expect(screen.getAllByText('On a higher plan').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('extension-install')).toBeNull();
});

test.each(['included', 'owned'] as const)(
    'an %s extension installs',
    async (state) => {
        installed = false;
        offerState = state;
        await render(wrap(<ExtensionDetailScreen extensionKey="orders" />));
        expect(await screen.findByTestId('extension-install')).toBeTruthy();
        expect(screen.queryByTestId('extension-web-only')).toBeNull();
        expect(
            screen.getByText(
                state === 'included'
                    ? 'Included in your plan — free'
                    : 'You have access',
            ),
        ).toBeTruthy();
    },
);

// Spec §3.4: a package shows every member's privacy declaration; installing
// one accepts that one's (the main's here: version 3, not the members' 7).
test('a package shows each member’s declaration; installing accepts its own', async () => {
    installed = false;
    members = ['orders-a', 'orders-b'];
    await render(wrap(<ExtensionDetailScreen extensionKey="orders" />));
    for (const k of members) {
        expect(await screen.findByTestId(`member-privacy-${k}`)).toBeTruthy();
        expect(
            calls.some(
                (c) =>
                    c.method === 'GET' && c.path === `/api/v1/extensions/${k}`,
            ),
        ).toBe(true);
    }
    // Each member's declaration has its own section, after the page's own.
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf('"Privacy declaration"')).toBeGreaterThan(-1);
    expect(tree.indexOf('"Privacy: Member orders-a"')).toBeGreaterThan(
        tree.indexOf('"Privacy declaration"'),
    );
    expect(tree).toContain('"Privacy: Member orders-b"');
    await fireEvent(
        screen.getByTestId('extension-accept-privacy'),
        'valueChange',
        true,
    );
    await fireEvent(screen.getByTestId('extension-install'), 'buttonPress');
    await waitFor(() =>
        expect(calls.some((c) => c.method === 'POST')).toBe(true),
    );
    const post = calls.find((c) => c.method === 'POST')!;
    expect(post.path).toBe('/api/v1/extensions/orders/installation');
    expect(JSON.parse(post.body).privacy_version).toBe(3);
});

test('an extension outside a package shows no member declarations', async () => {
    installed = false;
    await render(wrap(<ExtensionDetailScreen extensionKey="orders" />));
    expect(await screen.findByTestId('extension-install')).toBeTruthy();
    expect(screen.queryByTestId(/^member-privacy-/)).toBeNull();
});

test('the market list shows every extension, whatever its offer', async () => {
    await render(wrap(<MarketScreen />));
    for (const st of ['included', 'purchasable', 'hidden', 'owned'])
        expect(await screen.findByTestId(`extension-ext-${st}`)).toBeTruthy();
});

test.each([
    ['included', 'Included in your plan — free'],
    ['purchasable', 'Available to buy'],
    ['hidden', 'On a higher plan'],
    ['owned', 'You have access'],
] as const)('the %s badge reads %s', async (state, text) => {
    await render(wrap(<OfferPill state={state} />));
    expect(screen.getByText(text)).toBeTruthy();
    expect(canInstall(state)).toBe(state === 'included' || state === 'owned');
});

describe('price and trial badges', () => {
    const t = createTranslator(dictionaries.en, 'en');
    const base = {
        state: 'purchasable' as const,
        included_in: [],
        requires: [],
        package: null,
    };

    test('a subscription shows its monthly price', () => {
        expect(
            offerPrice(
                {
                    ...base,
                    price: {
                        model: 'subscription',
                        currency: 'USD',
                        month: '20.00',
                    },
                },
                t,
                'en',
            ),
        ).toBe('$20.00 / month');
    });

    test('a one-time price says so', () => {
        expect(
            offerPrice(
                {
                    ...base,
                    price: {
                        model: 'one_time',
                        currency: 'USD',
                        once: '50.00',
                    },
                },
                t,
                'en',
            ),
        ).toBe('$50.00 one-time');
    });

    test('no price once the workspace has the right, or without a price', () => {
        const price = {
            model: 'subscription',
            currency: 'USD',
            month: '20.00',
        } as const;
        expect(
            offerPrice({ ...base, state: 'owned', price }, t, 'en'),
        ).toBeNull();
        expect(offerPrice(base, t, 'en')).toBeNull();
    });

    test('the trial badge needs an available trial with days', () => {
        expect(
            offerTrial({ ...base, trial_available: true, trial_days: 7 }, t),
        ).toBe('Try: 7 days');
        expect(
            offerTrial({ ...base, trial_available: false, trial_days: 7 }, t),
        ).toBeNull();
        expect(offerTrial(base, t)).toBeNull();
    });
});
