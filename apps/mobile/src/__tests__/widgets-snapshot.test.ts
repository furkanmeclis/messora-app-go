import type { Schemas } from '@/api/client';
import {
    buildSnapshot,
    HIDDEN_AVATAR,
    staleOf,
    widgetUrl,
    type SnapshotInput,
    type WidgetSummary,
} from '@/widgets/snapshot';
import type { WidgetImages } from '@/widgets/types';

// Friday 11 December 2026, 15:00 in Istanbul.
const NOW = Date.parse('2026-12-11T12:00:00Z');
const TENANT = '7d3c2f7e-0000-4000-8000-000000000001';

const img = {
    markLight: 'file:///group/messora-mark-light.png',
} as WidgetImages;

function conversation(
    id: string,
    at: string,
    extra: Partial<Schemas['MobileWidgetConversation']> = {},
): Schemas['MobileWidgetConversation'] {
    return {
        id,
        contact_name: 'Ayşe Yılmaz',
        preview: 'Merhaba, siparişim nerede?',
        last_message_type: 'text',
        outbound: false,
        last_message_at: at,
        unread: true,
        ...extra,
    };
}

const summary = (over: Partial<WidgetSummary> = {}): WidgetSummary => ({
    generated_at: '2026-12-11T11:59:00Z',
    inbox: {
        unread: 5,
        unassigned: 2,
        assigned_to_me: 3,
        conversations: [
            conversation('c1', '2026-12-11T11:32:00Z'),
            conversation('c2', '2026-12-10T08:00:00Z', {
                contact_name: 'Mehmet Kaya',
                unread: false,
            }),
            conversation('c3', '2026-12-08T09:00:00Z', {
                contact_name: 'Can',
            }),
        ],
    },
    campaign: {
        id: 'k1',
        name: 'Kasım indirimi',
        status: 'completed',
        recipients: 1356,
        sent: 1300,
        delivered: 1248,
        read: 1248,
        replied: 87,
        started_at: '2026-12-10T06:00:00Z',
        finished_at: '2026-12-10T15:20:00Z',
    },
    ...over,
});

const input = (over: Partial<SnapshotInput> = {}): SnapshotInput => ({
    status: 'ok',
    summary: summary(),
    locale: 'en',
    workspace: { name: 'Acme Mağaza', tenantId: TENANT },
    showContent: true,
    appLock: false,
    now: NOW,
    img,
    timeZone: 'Europe/Istanbul',
    ...over,
});

describe('widget snapshot', () => {
    it('builds the inbox in English with three conversations', () => {
        const { inbox } = buildSnapshot(input());
        expect(inbox.state).toBe('ok');
        expect(inbox.v).toBe(1);
        expect(inbox.workspace).toBe('Acme Mağaza');
        expect(inbox.countText).toEqual({
            unread: '5',
            unassigned: '2',
            mine: '3',
        });
        expect(inbox.updated).toBe('Updated 14:59');
        expect(inbox.updatedStale).toBe('Not updated since 14:59');
        expect(inbox.stale).toBe(false);
        expect(inbox.t.unassignedShort).toBe('Unassigned 2');
        expect(inbox.t.mineLine).toBe('3 assigned to you');
        expect(inbox.t.unreadLine).toBe('5 unread');
        expect(inbox.showContent).toBe(true);
        expect(inbox.conversations.map((c) => c.time)).toEqual([
            '14:32',
            'Yesterday',
            'Tue',
        ]);
        expect(inbox.conversations[0]).toMatchObject({
            id: 'c1',
            name: 'Ayşe Yılmaz',
            initials: 'AY',
            preview: 'Merhaba, siparişim nerede?',
            unread: true,
            url: `messora://inbox/c1?workspace=${TENANT}`,
        });
        expect(inbox.conversations[0]?.avatar).toMatch(/^#[0-9A-F]{6}$/);
        expect(inbox.img).toBe(img);
    });

    it('links every count to the inbox filter of the workspace', () => {
        const { inbox, campaign, glance } = buildSnapshot(input());
        expect(inbox.url).toBe(`messora://inbox?workspace=${TENANT}`);
        expect(inbox.countUrl).toEqual({
            unread: `messora://inbox?unread=1&workspace=${TENANT}`,
            unassigned: `messora://inbox?assignee=unassigned&workspace=${TENANT}`,
            mine: `messora://inbox?assignee=me&workspace=${TENANT}`,
        });
        expect(campaign.url).toBe(`messora://campaigns/k1?workspace=${TENANT}`);
        expect(glance.url).toBe(inbox.url);
        expect(widgetUrl('inbox', undefined)).toBe('messora://inbox');
    });

    it('formats Turkish counts, dates and 99+', () => {
        const { inbox, glance } = buildSnapshot(
            input({
                locale: 'tr',
                summary: summary({
                    inbox: {
                        unread: 120,
                        unassigned: 1356,
                        assigned_to_me: 0,
                        conversations: [
                            conversation('c1', '2026-12-10T08:00:00Z'),
                            conversation('c2', '2026-12-01T08:00:00Z'),
                        ],
                    },
                }),
            }),
        );
        expect(inbox.countText).toEqual({
            unread: '99+',
            unassigned: '99+',
            mine: '0',
        });
        expect(inbox.counts).toEqual({
            unread: 120,
            unassigned: 1356,
            mine: 0,
        });
        expect(inbox.updated).toBe('Son güncelleme 14:59');
        expect(inbox.t.unassignedShort).toBe('Atanmamış 99+');
        expect(inbox.conversations.map((c) => c.time)).toEqual([
            'Dün',
            '01.12',
        ]);
        expect(glance.inline).toBe('99+ okunmamış · 99+ atanmamış');
    });

    it('handles zero and one conversation', () => {
        const none = buildSnapshot(
            input({
                summary: summary({
                    inbox: {
                        unread: 0,
                        unassigned: 0,
                        assigned_to_me: 0,
                        conversations: [],
                    },
                }),
            }),
        );
        expect(none.inbox.state).toBe('ok');
        expect(none.inbox.conversations).toEqual([]);
        expect(none.inbox.countText.unread).toBe('0');
        expect(none.inbox.t.emptyTitle).toBe('All caught up');

        const one = buildSnapshot(
            input({
                summary: summary({
                    inbox: {
                        unread: 1,
                        unassigned: 0,
                        assigned_to_me: 1,
                        conversations: [
                            conversation('c1', '2026-12-11T11:32:00Z'),
                        ],
                    },
                }),
            }),
        );
        expect(one.inbox.conversations).toHaveLength(1);
        expect(one.inbox.t.noMore).toBe("That's everything");
    });

    it('labels media previews with their kind', () => {
        const { inbox } = buildSnapshot(
            input({
                summary: summary({
                    inbox: {
                        unread: 2,
                        unassigned: 0,
                        assigned_to_me: 0,
                        conversations: [
                            conversation('c1', '2026-12-11T11:32:00Z', {
                                last_message_type: 'image',
                                preview: 'Kargo fişi',
                            }),
                            conversation('c2', '2026-12-11T11:00:00Z', {
                                last_message_type: 'audio',
                                preview: '',
                            }),
                            conversation('c3', '2026-12-11T10:00:00Z', {
                                last_message_type: 'text',
                                preview: '',
                            }),
                        ],
                    },
                }),
            }),
        );
        expect(inbox.conversations.map((c) => c.preview)).toEqual([
            'Photo · Kargo fişi',
            'Voice message',
            'Message',
        ]);
    });

    it('hides names and messages when the switch is off', () => {
        const { inbox, glance } = buildSnapshot(input({ showContent: false }));
        expect(inbox.state).toBe('ok');
        expect(inbox.showContent).toBe(false);
        for (const c of inbox.conversations) {
            expect(c).toMatchObject({
                name: 'Contact',
                initials: '•',
                avatar: HIDDEN_AVATAR,
                preview: 'New message',
            });
        }
        // Nothing of the real text is in the props.
        expect(JSON.stringify(inbox)).not.toMatch(/Ayşe|Merhaba|Mehmet/);
        expect(glance.countText.unread).toBe('5');
    });

    it('hides names under app lock whatever the switch says', () => {
        const { inbox, campaign, glance } = buildSnapshot(
            input({ appLock: true, showContent: true, locale: 'tr' }),
        );
        expect(inbox.state).toBe('locked');
        expect(inbox.showContent).toBe(false);
        expect(inbox.conversations[0]).toMatchObject({
            name: 'Kişi',
            preview: 'Yeni mesaj',
        });
        expect(inbox.countText.unread).toBe('5');
        expect(campaign.state).toBe('ok');
        expect(campaign.campaign?.name).toBe('Kasım indirimi');
        expect(glance.state).toBe('ok');
    });

    it('builds the campaign funnel in English and Turkish', () => {
        const en = buildSnapshot(input()).campaign.campaign;
        expect(en).toMatchObject({
            name: 'Kasım indirimi',
            status: 'completed',
            statusLabel: 'Completed',
            total: 1356,
            totalLabel: 'of 1,356 recipients',
            when: 'Finished yesterday 18:20',
        });
        expect(en?.stages.map((s) => [s.key, s.label, s.value, s.pct])).toEqual(
            [
                ['sent', 'Sent', '1,300', '96%'],
                ['delivered', 'Delivered', '1,248', '92%'],
                ['read', 'Read', '1,248', '92%'],
                ['replied', 'Replied', '87', '6%'],
            ],
        );
        expect(en?.stages[1]?.ratio).toBeCloseTo(1248 / 1356);

        const tr = buildSnapshot(input({ locale: 'tr' })).campaign.campaign;
        expect(tr?.totalLabel).toBe('1.356 alıcıdan');
        expect(tr?.when).toBe('Bitti: dün 18:20');
        expect(tr?.stages[1]).toMatchObject({ value: '1.248', pct: '%92' });
        expect(tr?.statusLabel).toBe('Tamamlandı');
    });

    it.each([
        ['preparing', 'Preparing'],
        ['running', 'Sending'],
        ['paused', 'Paused'],
        ['completed', 'Completed'],
        ['cancelled', 'Cancelled'],
        ['failed', 'Failed'],
    ] as const)('labels the %s campaign status', (status, label) => {
        const s = summary();
        const { campaign } = buildSnapshot(
            input({
                summary: {
                    ...s,
                    campaign: {
                        ...s.campaign!,
                        status,
                        finished_at: undefined,
                        started_at: '2026-12-11T06:00:00Z',
                    },
                },
            }),
        );
        expect(campaign.campaign?.status).toBe(status);
        expect(campaign.campaign?.statusLabel).toBe(label);
        expect(campaign.campaign?.when).toBe('Started 09:00');
    });

    it('shows no campaign when the workspace has none', () => {
        const { campaign } = buildSnapshot(
            input({ summary: summary({ campaign: null }) }),
        );
        expect(campaign.state).toBe('ok');
        expect(campaign.campaign).toBeUndefined();
        expect(campaign.url).toBe(`messora://campaigns?workspace=${TENANT}`);
        expect(campaign.t.noCampaignTitle).toBe('No campaigns yet');
    });

    it('marks the stale timeline entry', () => {
        const { inbox } = buildSnapshot(input());
        const stale = staleOf(inbox);
        expect(stale.stale).toBe(true);
        expect(stale.updatedStale).toBe('Not updated since 14:59');
        expect(inbox.stale).toBe(false);
    });

    it('writes the signed-out state without any data', () => {
        const snap = buildSnapshot(
            input({ status: 'signedOut', summary: null, workspace: null }),
        );
        for (const props of [snap.inbox, snap.campaign, snap.glance]) {
            expect(props.state).toBe('signedOut');
            expect(props.url).toBe('messora://');
            expect(props.workspace).toBe('');
            expect(props.updated).toBe('');
        }
        expect(snap.inbox.conversations).toEqual([]);
        expect(snap.inbox.countUrl.unread).toBe('messora://');
        expect(snap.campaign.campaign).toBeUndefined();
        expect(snap.glance.countText.unread).toBe('–');
        expect(snap.inbox.t.signedOutTitle).toBe('Sign in to Messora');
    });

    it('says when the role cannot read the inbox', () => {
        const { inbox, glance, campaign } = buildSnapshot(
            input({ summary: summary({ inbox: null }) }),
        );
        expect(inbox.state).toBe('noAccess');
        expect(glance.state).toBe('noAccess');
        expect(inbox.conversations).toEqual([]);
        expect(campaign.state).toBe('ok');
    });

    it('shows the error state and the placeholder without data', () => {
        const err = buildSnapshot(input({ status: 'error', summary: null }));
        expect(err.inbox.state).toBe('error');
        expect(err.campaign.state).toBe('error');
        expect(err.inbox.t.errorTitle).toBe("Couldn't load");

        const ph = buildSnapshot(
            input({ status: 'placeholder', summary: null }),
        );
        expect(ph.inbox.state).toBe('ok');
        expect(ph.inbox.workspace).toBe('Acme Mağaza');
        expect(ph.inbox.countText.unread).toBe('–');
        expect(ph.inbox.conversations).toEqual([]);
        expect(ph.campaign.campaign).toBeUndefined();
    });
});

describe('props for native storage', () => {
    // UserDefaults can't hold NSNull: a null in a widget's props stopped
    // the app at launch.
    const hasNull = (v: unknown): boolean =>
        v === null ||
        (typeof v === 'object' && Object.values(v as object).some(hasNull));

    it('the initial props hold no null', () => {
        const initial = jest.requireActual('@/widgets/initial-props');
        for (const props of [
            initial.initialInbox,
            initial.initialCampaign,
            initial.initialGlance,
        ]) {
            expect(hasNull(props)).toBe(false);
        }
    });

    it('withoutNulls drops null and undefined at any depth', () => {
        const { withoutNulls } = jest.requireActual('@/widgets/sync');
        expect(
            withoutNulls({
                a: null,
                b: { c: undefined, d: 1 },
                e: [null, 'x'],
            }),
        ).toEqual({ b: { d: 1 }, e: ['x'] });
    });
});
