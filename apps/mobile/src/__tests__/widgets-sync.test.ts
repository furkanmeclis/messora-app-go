import AsyncStorage from '@react-native-async-storage/async-storage';

import MessoraCampaign from '@/widgets/campaign-widget';
import MessoraGlance from '@/widgets/glance-widget';
import MessoraInbox from '@/widgets/inbox-widget';
import { readWidgetStore } from '@/widgets/state';
import {
    refreshWidgets,
    resetWidgetSyncForTests,
    rewriteWidgets,
    setShowContent,
    STALE_AFTER_MS,
    widgetsSessionEnded,
    widgetsShowWorkspace,
} from '@/widgets/sync';
import type { InboxProps } from '@/widgets/types';
import type { Workspace } from '@/workspace/workspaces';

// A mutable stand-in: the test switches the running update.
jest.mock('expo-updates', () => ({ __esModule: true, updateId: null }));

const TENANT = '7d3c2f7e-0000-4000-8000-000000000001';

const acme: Workspace = {
    id: `acme.messora.tech~${TENANT}`,
    host: 'acme.messora.tech',
    origin: 'https://acme.messora.tech',
    name: 'Acme',
    tenantId: TENANT,
    signedIn: true,
    addedAt: '2026-12-01T00:00:00Z',
};

const summary = {
    generated_at: '2026-12-11T11:59:00Z',
    inbox: {
        unread: 4,
        unassigned: 1,
        assigned_to_me: 2,
        conversations: [
            {
                id: 'c1',
                contact_name: 'Ayşe Yılmaz',
                preview: 'Merhaba',
                last_message_type: 'text',
                outbound: false,
                last_message_at: '2026-12-11T11:32:00Z',
                unread: true,
            },
        ],
    },
    campaign: null,
};

type Route = { status: number; body: unknown };
let routes: Record<string, Route>;
let calls: { method: string; path: string; body?: unknown }[];

const json = (r: Route) =>
    new Response(JSON.stringify(r.body), {
        status: r.status,
        headers: { 'Content-Type': 'application/json' },
    });

beforeEach(async () => {
    resetWidgetSyncForTests();
    await AsyncStorage.clear();
    jest.clearAllMocks();
    calls = [];
    routes = {
        'GET /api/v1/mobile/widget-summary': {
            status: 200,
            body: { data: summary, meta: {} },
        },
        'GET /api/v1/me/notification-preferences': {
            status: 200,
            body: { data: { mobile_previews: true }, meta: {} },
        },
        'PUT /api/v1/mobile/device': {
            status: 200,
            body: { data: {}, meta: {} },
        },
    };
    globalThis.fetch = jest.fn(async (req: Request) => {
        const path = new URL(req.url).pathname;
        const body = req.method === 'PUT' ? await req.json() : undefined;
        calls.push({ method: req.method, path, body });
        const r = routes[`${req.method} ${path}`];
        return json(r ?? { status: 404, body: { error: { code: 'nf' } } });
    }) as unknown as typeof fetch;
    await AsyncStorage.setItem(
        'messora.workspaces.v1',
        JSON.stringify({ workspaces: [acme], activeId: acme.id }),
    );
});

const inboxWrites = () =>
    (MessoraInbox.updateTimeline as jest.Mock).mock.calls as [
        { date: Date; props: InboxProps }[],
    ][];

describe('widget sync', () => {
    it('writes a fresh and a stale entry for every widget', async () => {
        await expect(refreshWidgets()).resolves.toBe('written');
        // The placeholder of the new workspace, then its data.
        const writes = inboxWrites();
        expect(writes).toHaveLength(2);
        const [fresh, stale] = writes[1]![0];
        expect(fresh!.props.state).toBe('ok');
        expect(fresh!.props.countText.unread).toBe('4');
        expect(fresh!.props.conversations[0]?.name).toBe('Ayşe Yılmaz');
        expect(stale!.props.stale).toBe(true);
        expect(stale!.date.getTime() - fresh!.date.getTime()).toBe(
            STALE_AFTER_MS,
        );
        expect(MessoraCampaign.updateTimeline).toHaveBeenCalled();
        expect(MessoraGlance?.updateTimeline).toHaveBeenCalled();
        const store = await readWidgetStore();
        // The switch took the push previews setting.
        expect(store.showContent).toBe(true);
        expect(store.shownWorkspace).toBe(acme.id);
        expect(store.reported?.[acme.id]).toBe(true);
        expect(calls).toContainEqual({
            method: 'PUT',
            path: '/api/v1/mobile/device',
            body: { widgets_enabled: true },
        });
    });

    it('skips a write that changes nothing', async () => {
        await refreshWidgets();
        const before = inboxWrites().length;
        await refreshWidgets();
        expect(inboxWrites()).toHaveLength(before);
        // The device is reported once.
        expect(
            calls.filter((c) => c.path === '/api/v1/mobile/device'),
        ).toHaveLength(1);
    });

    it('rewrites unchanged data after an update, for a new layout', async () => {
        await refreshWidgets();
        const before = inboxWrites().length;
        const updates = jest.requireMock<{ updateId: string | null }>(
            'expo-updates',
        );
        updates.updateId = 'a-new-update';
        try {
            await refreshWidgets();
        } finally {
            updates.updateId = null;
        }
        expect(inboxWrites()).toHaveLength(before + 1);
    });

    it('rewrites without names when the switch goes off', async () => {
        await refreshWidgets();
        await setShowContent(false);
        const last = inboxWrites().at(-1)![0][0]!.props;
        expect(last.showContent).toBe(false);
        expect(JSON.stringify(last)).not.toContain('Ayşe');
    });

    it('hides names when app lock was just turned on', async () => {
        await refreshWidgets();
        await rewriteWidgets({ biometricLock: true });
        const last = inboxWrites().at(-1)![0][0]!.props;
        expect(last.state).toBe('locked');
        expect(last.conversations[0]?.name).toBe('Contact');
    });

    it('keeps good data when a later fetch fails', async () => {
        await refreshWidgets();
        const before = inboxWrites().length;
        routes['GET /api/v1/mobile/widget-summary'] = {
            status: 500,
            body: { error: { code: 'internal' } },
        };
        await expect(refreshWidgets()).resolves.toBe('kept');
        expect(inboxWrites()).toHaveLength(before);
    });

    it('shows the error state when the first fetch fails', async () => {
        routes['GET /api/v1/mobile/widget-summary'] = {
            status: 500,
            body: { error: { code: 'internal' } },
        };
        await expect(refreshWidgets()).resolves.toBe('error');
        expect(inboxWrites().at(-1)![0][0]!.props.state).toBe('error');
    });

    it('signs the widgets out on 401 and when the session ends', async () => {
        routes['GET /api/v1/mobile/widget-summary'] = {
            status: 401,
            body: { error: { code: 'UNAUTHORIZED' } },
        };
        await expect(refreshWidgets()).resolves.toBe('signedOut');
        expect(inboxWrites().at(-1)![0][0]!.props.state).toBe('signedOut');

        routes['GET /api/v1/mobile/widget-summary'] = {
            status: 200,
            body: { data: summary, meta: {} },
        };
        await refreshWidgets();
        expect(inboxWrites().at(-1)![0][0]!.props.state).toBe('ok');
        await widgetsSessionEnded(acme.id);
        const last = inboxWrites().at(-1)![0][0]!.props;
        expect(last.state).toBe('signedOut');
        expect(last.conversations).toEqual([]);
        expect((await readWidgetStore()).reported?.[acme.id]).toBe(false);
    });

    it('shows a placeholder of a new workspace before its data', async () => {
        await refreshWidgets();
        const other: Workspace = {
            ...acme,
            id: 'other~t2',
            name: 'Other',
            tenantId: 't2',
        };
        const before = inboxWrites().length;
        await widgetsShowWorkspace(other);
        const writes = inboxWrites().slice(before);
        expect(writes[0]![0][0]!.props).toMatchObject({
            workspace: 'Other',
            conversations: [],
            countText: { unread: '–', unassigned: '–', mine: '–' },
        });
        expect(writes.at(-1)![0][0]!.props.workspace).toBe('Other');
    });

    it('skips a push of another workspace', async () => {
        await expect(
            refreshWidgets({ onlyTenant: 'someone-else' }),
        ).resolves.toBe('skipped');
        expect(inboxWrites()).toHaveLength(0);
    });

    it('writes signed out without a workspace', async () => {
        await AsyncStorage.removeItem('messora.workspaces.v1');
        await expect(refreshWidgets()).resolves.toBe('signedOut');
        expect(calls).toEqual([]);
    });

    it('never writes null or undefined to native storage, in any state', async () => {
        // UserDefaults throws on NSNull; SharedPreferences gets the same props.
        const hasEmpty = (v: unknown): boolean =>
            v === null ||
            v === undefined ||
            (typeof v === 'object' &&
                !(v instanceof Date) &&
                Object.values(v as object).some(hasEmpty));
        await refreshWidgets(); // ok, no campaign
        routes['GET /api/v1/mobile/widget-summary'] = {
            status: 500,
            body: { error: { code: 'X' } },
        };
        resetWidgetSyncForTests();
        await refreshWidgets(); // error
        routes['GET /api/v1/mobile/widget-summary'] = {
            status: 401,
            body: { error: { code: 'UNAUTHORIZED' } },
        };
        await refreshWidgets(); // signed out
        await widgetsShowWorkspace({ ...acme, id: 'n~t3', tenantId: 't3' }); // placeholder
        await widgetsSessionEnded(acme.id); // sign-out
        await AsyncStorage.removeItem('messora.workspaces.v1');
        await refreshWidgets(); // no workspace
        let writes = 0;
        for (const widget of [MessoraInbox, MessoraCampaign, MessoraGlance]) {
            for (const fn of [widget?.updateTimeline, widget?.updateSnapshot]) {
                if (!fn) continue;
                for (const args of (fn as jest.Mock).mock.calls) {
                    writes += 1;
                    expect(hasEmpty(args[0])).toBe(false);
                }
            }
        }
        expect(writes).toBeGreaterThan(3);
    });
});
