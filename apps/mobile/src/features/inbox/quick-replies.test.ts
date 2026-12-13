import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ApiClient } from '@/api/client';

import {
    dismissDeviceOffer,
    fetchQuickReplies,
    matchQuickReplies,
    normalizeShortcut,
    offerDeviceReplies,
    renderQuickReply,
    slashQuery,
    uploadDeviceReplies,
    type QuickReply,
} from './quick-replies';

const meta = { request_id: 'r' };
const reply = (id: string, shortcut: string, body: string): QuickReply => ({
    id,
    shortcut,
    title: shortcut,
    body,
    media_asset_id: null,
    created_by: null,
    created_at: '2026-12-13T10:00:00Z',
    updated_at: '2026-12-13T10:00:00Z',
});
const ok = (data: unknown) => ({
    data: { data, meta },
    response: { ok: true, status: 200 } as Response,
});

type Call = { path: string; body?: unknown };
function fakeApi(server: QuickReply[]) {
    const calls: Call[] = [];
    const api = {
        GET: jest.fn(async (path: string) => {
            calls.push({ path });
            return ok(server);
        }),
        POST: jest.fn(async (path: string, init: { body: unknown }) => {
            calls.push({ path, body: init.body });
            return ok(reply('new', 'x', 'y'));
        }),
    };
    return { api: api as unknown as ApiClient, calls };
}

const WS = 'ws1';
const device = [
    { id: 'a', shortcut: 'hours', text: 'We open at 9' },
    { id: 'b', shortcut: 'bye', text: 'Goodbye' },
];

beforeEach(async () => {
    await AsyncStorage.clear();
});

describe('team quick replies', () => {
    it('reads the list from the API, not from the device', async () => {
        await AsyncStorage.setItem(
            `messora.quick-replies.${WS}`,
            JSON.stringify(device),
        );
        const { api, calls } = fakeApi([reply('1', 'hours', 'Server text')]);
        const list = await fetchQuickReplies(api);
        expect(calls).toEqual([{ path: '/quick-replies' }]);
        expect(list.map((r) => r.body)).toEqual(['Server text']);
    });

    it('lowercases like the server and the panel, not like Turkish', () => {
        expect(normalizeShortcut('Istanbul')).toBe('istanbul');
        expect(slashQuery('/Istanbul')).toBe('istanbul');
    });

    it('normalises shortcuts like the server and matches "/"', () => {
        expect(normalizeShortcut('/Kargo Süresi!')).toBe('kargo-süresi');
        expect(slashQuery('/ho')).toBe('ho');
        expect(slashQuery('hi /ho')).toBeNull();
        const list = [reply('1', 'hours', 'We open at 9')];
        expect(matchQuickReplies(list, 'ho')).toHaveLength(1);
        expect(matchQuickReplies(list, 'open')).toHaveLength(1);
        expect(matchQuickReplies(list, 'x')).toHaveLength(0);
    });

    it('fills the variables like the server', () => {
        expect(
            renderQuickReply('Merhaba {{contact.name}}', 'Ayşe', 'Ali'),
        ).toBe('Merhaba Ayşe');
        expect(renderQuickReply('Merhaba {{contact.name}}', '', 'Ali')).toBe(
            'Merhaba',
        );
        expect(
            renderQuickReply(
                '{{ agent.name }}: hi {{contact.name}}',
                'Can',
                'Ali',
            ),
        ).toBe('Ali: hi Can');
    });
});

describe('the one-time offer to upload device replies', () => {
    it('offers the device replies once, then never again', async () => {
        await AsyncStorage.setItem(
            `messora.quick-replies.${WS}`,
            JSON.stringify(device),
        );
        const first = await offerDeviceReplies(WS, []);
        expect(first.map((r) => r.shortcut)).toEqual(['bye', 'hours']);

        const { api, calls } = fakeApi([]);
        await uploadDeviceReplies(api, WS, first);
        expect(calls.map((c) => c.path)).toEqual([
            '/quick-replies',
            '/quick-replies',
        ]);
        expect(calls[0]?.body).toEqual({
            shortcut: 'bye',
            title: 'bye',
            body: 'Goodbye',
        });
        // Ran: the offer is gone and the device copy is cleared.
        expect(await offerDeviceReplies(WS, [])).toEqual([]);
        expect(
            await AsyncStorage.getItem(`messora.quick-replies.${WS}`),
        ).toBeNull();
    });

    it('does not offer what the team already has, and not twice after "not now"', async () => {
        await AsyncStorage.setItem(
            `messora.quick-replies.${WS}`,
            JSON.stringify(device),
        );
        const team = [reply('1', 'HOURS', 'Server')];
        const offered = await offerDeviceReplies(WS, team);
        expect(offered.map((r) => r.shortcut)).toEqual(['bye']);

        // Skipping counts as having run.
        await dismissDeviceOffer(WS);
        expect(await offerDeviceReplies(WS, [])).toEqual([]);
    });

    it('offers nothing when the device has no replies', async () => {
        expect(await offerDeviceReplies(WS, [])).toEqual([]);
    });

    it('keeps the offer for another try when an upload fails', async () => {
        await AsyncStorage.setItem(
            `messora.quick-replies.${WS}`,
            JSON.stringify(device),
        );
        const { api } = fakeApi([]);
        (api.POST as unknown as jest.Mock).mockImplementationOnce(async () => ({
            error: { error: { code: 'FORBIDDEN' } },
            response: { ok: false, status: 403 } as Response,
        }));
        const offered = await offerDeviceReplies(WS, []);
        await expect(
            uploadDeviceReplies(api, WS, offered),
        ).rejects.toBeDefined();
        expect((await offerDeviceReplies(WS, [])).length).toBeGreaterThan(0);
    });
});
