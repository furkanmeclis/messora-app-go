import type { Schemas } from '@/api/client';
import { conversationQuery, matchesFilters } from '@/features/inbox/api';
import {
    buildTimeline,
    eventText,
    formatDuration,
    mergeMessages,
    previewText,
    ticks,
    windowState,
} from '@/features/inbox/format';
import {
    handlesOf,
    insertMention,
    matchMembers,
    mentionAt,
    mentioned,
} from '@/features/inbox/mentions';
import { libraryReply } from '@/features/inbox/library-reply';
import { offerReply } from '@/features/inbox/offer';
import {
    matchQuickReplies,
    normalizeShortcut,
    slashQuery,
    upsertQuickReply,
} from '@/features/inbox/quick-replies';
import {
    emptyValues,
    metaComponents,
    missingSlots,
    positions,
    templateParams,
    templatePreview,
} from '@/features/inbox/template-params';
import { templateView } from '@/features/inbox/template-snapshot';
import { slotsOf } from '@/features/inbox/templates';
import { dictionaries } from '@/i18n/messages';
import { createTranslator } from '@/i18n/translate';

const t = createTranslator(dictionaries.en, 'en');
const NOW = Date.parse('2026-11-29T12:00:00Z');

const msg = (
    id: string,
    at: string,
    extra: Partial<Schemas['InboxMessage']> = {},
): Schemas['InboxMessage'] => ({
    id,
    direction: 'inbound',
    type: 'text',
    body: id,
    status: 'received',
    wamid: null,
    reply_to_wamid: null,
    source: 'webhook',
    sent_by: null,
    ai_usage_id: null,
    error_code: null,
    error_title: null,
    media: null,
    template: null,
    reaction: null,
    reactions: [],
    occurred_at: at,
    sent_at: null,
    delivered_at: null,
    read_at: null,
    failed_at: null,
    created_at: at,
    ...extra,
});

describe('conversation list helpers', () => {
    it('previews the last message', () => {
        expect(
            previewText(t, {
                body: '*Merhaba* _dünya_',
                direction: 'inbound',
                status: 'received',
                type: 'text',
            }),
        ).toBe('Merhaba dünya');
        expect(
            previewText(t, {
                body: '',
                direction: 'inbound',
                status: 'received',
                type: 'image',
            }),
        ).toBe('Photo');
        expect(
            previewText(t, {
                body: '[template] order_shipped',
                direction: 'outbound',
                status: 'sent',
                type: 'template',
            }),
        ).toBe('Template: order_shipped');
        expect(previewText(t, null)).toBe('');
    });

    it('knows the 24-hour window', () => {
        expect(
            windowState(
                {
                    window_open: true,
                    window_expires_at: new Date(
                        NOW + 90 * 60_000,
                    ).toISOString(),
                },
                NOW,
            ),
        ).toEqual({
            open: true,
            expiresAt: NOW + 90 * 60_000,
            msLeft: 90 * 60_000,
        });
        expect(
            windowState(
                {
                    window_open: true,
                    window_expires_at: new Date(NOW - 1).toISOString(),
                },
                NOW,
            ),
        ).toEqual({ open: false });
        expect(
            windowState({ window_open: false, window_expires_at: null }, NOW),
        ).toEqual({
            open: false,
        });
        expect(formatDuration(90 * 60_000, 'en-GB')).toBe('1 h 30 min');
        expect(formatDuration(3 * 3600_000, 'tr-TR')).toBe('3 sa');
        expect(formatDuration(10_000, 'en-GB')).toBe('<1 min');
    });

    it('filters locally like the API', () => {
        const c = {
            status: 'open',
            assignee: { id: 'u1', name: 'A' },
            unread_count: 0,
            contact: { id: 'k1' },
        } as Schemas['Conversation'];
        expect(matchesFilters(c, { assignee: 'me' }, 'u1')).toBe(true);
        expect(matchesFilters(c, { assignee: 'unassigned' }, 'u1')).toBe(false);
        expect(matchesFilters(c, { unread: true }, 'u1')).toBe(false);
        expect(matchesFilters(c, { status: 'closed' }, 'u1')).toBe(false);
        expect(matchesFilters(c, {}, 'u1', new Set(['k2']))).toBe(false);
        expect(
            conversationQuery({
                assignee: 'all',
                status: 'all',
                q: ' x ',
                unread: true,
            }),
        ).toEqual({ q: 'x', unread: true });
    });

    it('ticks follow the delivery status', () => {
        expect(ticks('sent')).toBe('one');
        expect(ticks('delivered')).toBe('two');
        expect(ticks('read')).toBe('read');
        expect(ticks('failed')).toBe('failed');
        expect(ticks('pending')).toBe('clock');
        expect(ticks('received')).toBeNull();
    });
});

describe('thread timeline', () => {
    it('merges pages once and orders messages, notes, events and the outbox', () => {
        const a = msg('a', '2026-11-28T09:00:00Z');
        const b = msg('b', '2026-11-29T09:00:00Z');
        const c = msg('c', '2026-11-29T10:00:00Z');
        const messages = mergeMessages([
            [c, b],
            [b, a],
        ]);
        expect(messages.map((m) => m.id)).toEqual(['c', 'b', 'a']);
        const items = buildTimeline(
            {
                messages,
                notes: [
                    {
                        id: 'n',
                        author: { id: 'u', name: 'Ayşe' },
                        author_type: 'user',
                        body: 'note',
                        for_ai: false,
                        created_at: '2026-11-29T09:30:00Z',
                    },
                    // Older than every loaded message: waits for its page.
                    {
                        id: 'old',
                        author: null,
                        author_type: 'system',
                        body: 'old',
                        for_ai: false,
                        created_at: '2026-11-01T09:30:00Z',
                    },
                ],
                events: [
                    {
                        id: 'e',
                        kind: 'closed',
                        actor_name: 'Mehmet',
                        actor_type: 'user',
                        assignee: null,
                        created_at: '2026-11-29T10:30:00Z',
                    },
                ],
                outbox: [
                    {
                        id: 'o',
                        workspaceId: 'w',
                        conversationId: 'x',
                        payload: { type: 'text', body: 'typed offline' },
                        createdAt: '2026-11-29T08:00:00Z',
                        state: 'queued',
                        attempts: 0,
                        nextAttemptAt: 0,
                        blocked: false,
                    },
                ],
            },
            t,
            NOW,
            'en-GB',
        );
        expect(
            items.map((i) => i.key.split(':')[0] + ':' + i.key.split(':')[1]),
        ).toEqual([
            expect.stringMatching(/^d:/),
            'm:a',
            expect.stringMatching(/^d:/),
            'm:b',
            'n:n',
            'm:c',
            'e:e',
            'o:o',
        ]);
        expect(items[2]).toMatchObject({ kind: 'day', label: 'Today' });
    });

    it('describes events', () => {
        expect(
            eventText(t, {
                id: 'e',
                kind: 'assigned',
                actor_name: 'Mehmet',
                actor_type: 'user',
                assignee: { id: 'u', name: 'Ayşe' },
                created_at: '',
            }),
        ).toBe('Mehmet assigned the conversation to Ayşe');
        expect(
            eventText(t, {
                id: 'e',
                kind: 'opted_out',
                actor_name: null,
                actor_type: 'system',
                assignee: null,
                created_at: '',
            }),
        ).toBe('The contact opted out');
    });
});

describe('mentions', () => {
    const members = [
        { id: '1', name: 'Ayşe Yılmaz', email: 'ayse@acme.com' },
        { id: '2', name: 'Mehmet Kaya', email: 'mk@acme.com' },
    ];

    it('has the API handles', () => {
        expect(handlesOf(members[0]!)).toEqual([
            'ayse',
            'ayşe',
            'ayşeyılmaz',
            'ayşe.yılmaz',
        ]);
    });

    it('finds the mention at the cursor and inserts a handle', () => {
        const text = 'Bak @ay';
        const at = mentionAt(text, text.length)!;
        expect(at).toEqual({ start: 4, query: 'ay' });
        expect(matchMembers(members, at.query).map((m) => m.id)).toEqual(['1']);
        expect(insertMention(text, at, members[0]!)).toEqual({
            text: 'Bak @AyşeYılmaz ',
            cursor: 16,
        });
        expect(mentionAt('mail ayse@acme', 14)).toBeNull();
        expect(mentionAt('no mention', 5)).toBeNull();
    });

    it('agrees with the API on who is mentioned', () => {
        expect(
            mentioned(
                '@AyşeYılmaz ve @mk bakar mı? ayse@acme.com',
                members,
            ).map((m) => m.id),
        ).toEqual(['1', '2']);
    });
});

describe('quick replies', () => {
    it('keeps shortcuts unique and matches "/"', () => {
        let list = upsertQuickReply([], {
            id: '1',
            shortcut: '/Hours ',
            text: 'We open at 9',
        });
        list = upsertQuickReply(list, {
            id: '2',
            shortcut: 'hours',
            text: 'Replaced',
        });
        expect(list).toEqual([
            { id: '2', shortcut: 'hours', text: 'Replaced' },
        ]);
        expect(normalizeShortcut('Kargo Süresi!')).toBe('kargo-süresi');
        expect(slashQuery('/ho')).toBe('ho');
        expect(slashQuery('hi /ho')).toBeNull();
        expect(matchQuickReplies(list, 'ho')).toHaveLength(1);
        expect(matchQuickReplies(list, 'place')).toHaveLength(1);
        expect(matchQuickReplies(list, 'x')).toHaveLength(0);
    });
});

const template: Schemas['Template'] = {
    id: 't1',
    account_id: 'a1',
    name: 'order_shipped',
    language: 'tr',
    category: 'UTILITY',
    parameter_format: 'POSITIONAL',
    rejected_reason: '',
    status: 'APPROVED',
    components: [
        { type: 'HEADER', format: 'TEXT', text: 'Sipariş {{1}}' },
        { type: 'BODY', text: 'Merhaba {{1}}, kargonuz {{2}} ile yolda.' },
        { type: 'FOOTER', text: 'Messora' },
        {
            type: 'BUTTONS',
            buttons: [
                { type: 'URL', text: 'Takip', url: 'https://x.co/t/{{1}}' },
                { type: 'QUICK_REPLY', text: 'Teşekkürler' },
            ],
        },
    ],
};

describe('templates', () => {
    it('collects the values to send', () => {
        const slots = slotsOf(template);
        expect(slots).toMatchObject({
            header: ['1'],
            body: ['1', '2'],
            urlButtons: [0],
        });
        const v = emptyValues();
        expect(missingSlots(slots, v)).toEqual([
            'header.1',
            'body.1',
            'body.2',
            'button.0',
        ]);
        v.header['1'] = '#42';
        v.body = { '1': 'Ayşe', '2': 'Yurtiçi' };
        v.buttons[0] = 'TR42';
        expect(missingSlots(slots, v)).toEqual([]);
        expect(templateParams(template, v)).toEqual({
            header: ['#42'],
            body: ['Ayşe', 'Yurtiçi'],
            buttons: ['TR42'],
        });
        expect(templatePreview(template, v)).toBe(
            'Merhaba Ayşe, kargonuz Yurtiçi ile yolda.',
        );
        expect(metaComponents(template, v)).toEqual([
            { type: 'header', parameters: [{ type: 'text', text: '#42' }] },
            {
                type: 'body',
                parameters: [
                    { type: 'text', text: 'Ayşe' },
                    { type: 'text', text: 'Yurtiçi' },
                ],
            },
            {
                type: 'button',
                sub_type: 'url',
                index: '0',
                parameters: [{ type: 'text', text: 'TR42' }],
            },
        ]);
    });

    it('gives a link its value when other buttons come before it', () => {
        const link = (n: number) => ({
            type: 'URL',
            text: `Link ${n}`,
            url: `https://x.co/${n}/{{1}}`,
        });
        const reply = { type: 'QUICK_REPLY', text: 'Teşekkürler' };
        const phone = {
            type: 'PHONE_NUMBER',
            text: 'Ara',
            phone_number: '+905321234567',
        };
        const send = (buttons: object[], values: Record<number, string>) => {
            const t = {
                ...template,
                components: [
                    { type: 'BODY', text: 'Merhaba' },
                    { type: 'BUTTONS', buttons },
                ],
            } as Schemas['Template'];
            const v = { ...emptyValues(), buttons: values };
            expect(missingSlots(slotsOf(t), v)).toEqual([]);
            return {
                params: templateParams(t, v)?.buttons,
                // A new conversation names the button itself.
                indexes: metaComponents(t, v).map((c) => c.index),
            };
        };
        expect(send([reply, link(1)], { 1: ' TR42 ' })).toEqual({
            params: ['', 'TR42'],
            indexes: ['1'],
        });
        expect(send([phone, link(1), reply, link(2)], { 1: 'a', 3: 'b' }))
            // Buttons after the last link need no entry.
            .toEqual({ params: ['', 'a', '', 'b'], indexes: ['1', '3'] });
        expect(send([link(1), reply], { 0: 'a' }).params).toEqual(['a']);
        expect(send([reply, phone], {}).params).toBeUndefined();
    });

    it('keeps a carousel card’s buttons apart, by their own position', () => {
        const buttons = [
            { type: 'QUICK_REPLY', text: 'Sepete ekle' },
            { type: 'URL', text: 'İncele', url: 'https://x.co/p/{{1}}' },
        ];
        const carousel = {
            ...template,
            components: [
                { type: 'BODY', text: 'Yeni gelenler' },
                {
                    type: 'CAROUSEL',
                    cards: [{ components: [{ type: 'BUTTONS', buttons }] }],
                },
            ],
        } as Schemas['Template'];
        expect(slotsOf(carousel).urlButtons).toEqual([]);
        expect(templateParams(carousel, emptyValues())).toBeUndefined();
        expect(positions([1], { 1: 'canta' })).toEqual(['', 'canta']);
    });

    it('renders a sent snapshot like the web', () => {
        const v = templateView(
            {
                name: 'promo',
                language: 'en',
                source: 'sent',
                version: 1,
                header: {
                    format: 'IMAGE',
                    media: { file_id: 'f1', filename: 'promo.jpg' },
                },
                body: {
                    raw_text: 'Hi {{1}}',
                    text: 'Hi Ayşe',
                    params: { '1': 'Ayşe' },
                },
                buttons: [{ type: 'copy_code', text: 'Copy', code: 'SAVE10' }],
                cards: [
                    {
                        header: { format: 'IMAGE', media: { asset_id: 'as1' } },
                        body: {
                            raw_text: 'Card {{1}}',
                            text: 'Card A',
                            params: { '1': 'A' },
                        },
                    },
                ],
                authentication: { code: '123456' },
                limited_time_offer: {
                    has_expiration: true,
                    expiration_time_ms: 99,
                },
            },
            (id) => `media/${id}`,
            (id) => `asset/${id}`,
        );
        expect(v.mediaSrc).toBe('media/f1');
        expect(v.cardMedia).toEqual(['asset/as1']);
        expect(v.body).toEqual({ '1': 'Ayşe' });
        expect(v.coupon).toBe('SAVE10');
        expect(v.otp).toBe('123456');
        expect(v.expiresAt).toBe(99);
        expect(v.parsed.buttons[0]?.type).toBe('COPY_CODE');
    });
});

describe('offers', () => {
    it('sends the library image with the offer as caption', () => {
        const o = {
            id: 'o',
            title: 'Kış indirimi',
            discount_text: '%20',
            description: 'Tüm ürünlerde',
            coupon_code: 'KIS20',
            cta_url: 'https://acme.com',
            image_asset_id: 'asset-1',
        } as Schemas['Offer'];
        expect(offerReply(o)).toEqual({
            body: {
                type: 'image',
                media: {
                    asset_id: 'asset-1',
                    caption:
                        '*Kış indirimi*\n%20\nTüm ürünlerde\n`KIS20`\nhttps://acme.com',
                },
            },
            preview: 'Kış indirimi',
        });
        expect(offerReply({ ...o, image_asset_id: null }).body).toMatchObject({
            type: 'text',
        });
    });
});

test('a media library file is sent by asset id', () => {
    expect(
        libraryReply(
            { id: 'a1', kind: 'document', name: 'menu.pdf' },
            'Our menu',
        ),
    ).toEqual({
        type: 'document',
        media: { asset_id: 'a1', filename: 'menu.pdf', caption: 'Our menu' },
    });
    expect(
        libraryReply({ id: 'a2', kind: 'audio', name: 'v.ogg' }, 'x'),
    ).toEqual({
        type: 'audio',
        media: { asset_id: 'a2' },
    });
});

describe('openConversationId', () => {
    const { openConversationId } = jest.requireActual<
        typeof import('@/features/inbox/in-app-banner')
    >('@/features/inbox/in-app-banner');
    it('names the conversation on screen', () => {
        expect(openConversationId('/inbox/abc-123')).toBe('abc-123');
    });
    it('ignores the list and the other inbox screens', () => {
        expect(openConversationId('/inbox')).toBeNull();
        expect(openConversationId('/inbox/new')).toBeNull();
        expect(openConversationId('/inbox/info')).toBeNull();
        expect(openConversationId('/contacts/abc')).toBeNull();
    });
});
