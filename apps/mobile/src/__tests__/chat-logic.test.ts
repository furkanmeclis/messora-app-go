import type { Schemas } from '@/api/client';
import { contrast } from '@/design/color';
import { palettes } from '@/design/tokens';
import { chatPalette } from '@/features/inbox/chat/palette';
import {
    clampZoom,
    fitMedia,
    panLimit,
    waveform,
} from '@/features/inbox/chat/media-logic';
import {
    isLooseReaction,
    looseReactionText,
    nextReaction,
    ownReaction,
    reactInPages,
    reactionBadge,
    reactionsLabel,
    reactorName,
    withOwnReaction,
} from '@/features/inbox/chat/reactions';
import {
    GROUP_GAP_MS,
    buildChat,
    countNewSince,
    messageSnippet,
    messageTimes,
    outboxSnippet,
    rowIndexOf,
    rowType,
    stickyIndices,
    unreadIndex,
    fromPhone,
    connectedAuthor,
    senderKey,
    type ChatRow,
} from '@/features/inbox/chat/thread';
import {
    FIGURE_SPACE,
    metaSpacer,
    metaTextWidth,
} from '@/features/inbox/chat/meta-logic';
import {
    REPLY_SWIPE,
    replyDrag,
    replyTriggered,
} from '@/features/inbox/chat/swipe-logic';
import { voiceMedia } from '@/features/inbox/chat/voice';
import {
    buildTimeline,
    countdownTick,
    formatDuration,
    ticks,
    windowState,
    windowTone,
} from '@/features/inbox/format';
import { conversationQuery } from '@/features/inbox/api';
import { chipFilters, chipsFor, rowPreview } from '@/features/inbox/list-logic';
import { fileBadge } from '@/features/inbox/media';
import { browseTemplates } from '@/features/templates/browse';
import { definitionView } from '@/features/inbox/template-view';
import { fillVariables } from '@/features/inbox/templates';
import { dictionaries } from '@/i18n/messages';
import { createTranslator } from '@/i18n/translate';
import type { OutboxItem } from '@/outbox/outbox';
import { replyBody } from '@/outbox/send';
import { menuActions } from '@/ui/kit/menu';

jest.mock('expo-audio', () => ({}));

const t = createTranslator(dictionaries.en, 'en');
const NOW = Date.parse('2026-11-29T12:00:00Z');

type Msg = Schemas['InboxMessage'];

const msg = (id: string, at: string, extra: Partial<Msg> = {}): Msg => ({
    id,
    direction: 'inbound',
    type: 'text',
    body: id,
    status: 'received',
    wamid: `wamid.${id}`,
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

const out = (id: string, at: string, extra: Partial<Msg> = {}) =>
    msg(id, at, {
        direction: 'outbound',
        status: 'delivered',
        source: 'panel',
        sent_by: 'user',
        ...extra,
    });

const outboxItem = (
    id: string,
    at: string,
    payload: OutboxItem['payload'],
): OutboxItem => ({
    id,
    workspaceId: 'w',
    conversationId: 'c',
    payload,
    createdAt: at,
    state: 'queued',
    attempts: 0,
    nextAttemptAt: 0,
    blocked: false,
});

/** Messages are listed newest first by the API; the chat is oldest first. */
const chat = (
    messages: Msg[],
    opts: { unread?: number; outbox?: OutboxItem[] } = {},
) =>
    buildChat(
        buildTimeline(
            {
                messages: [...messages].reverse(),
                outbox: opts.outbox,
                complete: true,
            },
            t,
            NOW,
            'en-GB',
        ),
        t,
        { unread: opts.unread },
    );

const bubbles = (rows: ChatRow[]) =>
    rows.flatMap((r) =>
        r.kind === 'message' || r.kind === 'outbox'
            ? [
                  {
                      id: r.kind === 'message' ? r.message.id : r.item.id,
                      first: r.first,
                      last: r.last,
                  },
              ]
            : [],
    );

describe('message grouping', () => {
    it('groups consecutive bubbles of one side close in time', () => {
        const rows = chat([
            msg('a', '2026-11-29T09:00:00Z'),
            msg('b', '2026-11-29T09:01:00Z'),
            out('c', '2026-11-29T09:02:00Z'),
            out('d', '2026-11-29T09:03:00Z'),
            // More than ten minutes later: a new group.
            out('e', '2026-11-29T09:30:00Z'),
        ]);
        expect(bubbles(rows)).toEqual([
            { id: 'a', first: true, last: false },
            { id: 'b', first: false, last: true },
            { id: 'c', first: true, last: false },
            { id: 'd', first: false, last: true },
            { id: 'e', first: true, last: true },
        ]);
        expect(GROUP_GAP_MS).toBe(600_000);
    });

    it('joins the outbox to our last bubbles', () => {
        const rows = chat([out('a', '2026-11-29T11:58:00Z')], {
            outbox: [
                outboxItem('o', '2026-11-29T11:59:00Z', {
                    type: 'text',
                    body: 'typed',
                }),
            ],
        });
        expect(bubbles(rows)).toEqual([
            { id: 'a', first: true, last: false },
            { id: 'o', first: false, last: true },
        ]);
    });

    it('breaks groups at a day line and gives each row a type', () => {
        const rows = chat([
            msg('a', '2026-11-28T23:58:00Z'),
            msg('b', '2026-11-29T00:01:00Z'),
        ]);
        // Day lines (Yesterday / Today, in local time) stick to the top.
        const days = rows.filter((r) => r.kind === 'day');
        expect(stickyIndices(rows)).toEqual(
            rows.flatMap((r, i) => (r.kind === 'day' ? [i] : [])),
        );
        expect(days.length).toBeGreaterThanOrEqual(1);
        expect(rowType(rows.find((r) => r.kind === 'message')!)).toBe(
            'inbound-text',
        );
    });
});

describe('date separators', () => {
    it('labels today and yesterday', () => {
        const rows = chat([
            msg('a', new Date(NOW - 86_400_000).toISOString()),
            msg('b', new Date(NOW - 60_000).toISOString()),
        ]);
        const labels = rows.flatMap((r) => (r.kind === 'day' ? [r.label] : []));
        expect(labels).toEqual(['Yesterday', 'Today']);
    });
});

describe('the unread line', () => {
    const messages = [
        msg('a', '2026-11-29T09:00:00Z'),
        out('b', '2026-11-29T09:01:00Z'),
        msg('c', '2026-11-29T09:02:00Z'),
        msg('d', '2026-11-29T09:03:00Z'),
    ];

    it('sits before the first unread customer message', () => {
        const rows = chat(messages, { unread: 2 });
        const at = rows.findIndex((r) => r.kind === 'unread');
        expect(rows[at]).toMatchObject({ kind: 'unread', count: 2 });
        expect(rows[at + 1]).toMatchObject({
            kind: 'message',
            message: { id: 'c' },
            first: true,
        });
    });

    it('is absent without unread messages', () => {
        expect(chat(messages).some((r) => r.kind === 'unread')).toBe(false);
        expect(unreadIndex([], 3)).toBe(-1);
    });

    it('goes on top when fewer messages are loaded than unread', () => {
        const rows = chat(messages, { unread: 9 });
        const first = rows.findIndex((r) => r.kind === 'message');
        expect(rows[first - 1]).toMatchObject({ kind: 'unread' });
    });
});

describe('the chat imported from the phone', () => {
    const history = (id: string, at: string, extra: Partial<Msg> = {}) =>
        msg(id, at, { source: 'history', ...extra });

    it('ends with one line, and no marker on the messages', () => {
        const rows = chat([
            history('a', '2026-11-29T09:00:00Z'),
            history('b', '2026-11-29T09:01:00Z'),
            msg('c', '2026-11-29T09:02:00Z'),
        ]);
        expect(rows.map((r) => r.kind)).toEqual([
            'day',
            'message',
            'message',
            'imported',
            'message',
        ]);
        // The line breaks the group.
        expect(bubbles(rows)).toEqual([
            { id: 'a', first: true, last: false },
            { id: 'b', first: false, last: true },
            { id: 'c', first: true, last: true },
        ]);
        expect(fromPhone(history('a', '2026-11-29T09:00:00Z'))).toBe(false);
    });

    it('comes before the unread line, and is absent without an import', () => {
        const rows = chat(
            [
                history('a', '2026-11-29T09:00:00Z'),
                msg('b', '2026-11-29T09:02:00Z'),
            ],
            { unread: 1 },
        );
        expect(rows.map((r) => r.kind)).toEqual([
            'day',
            'message',
            'imported',
            'unread',
            'message',
        ]);
        expect(
            chat([msg('a', '2026-11-29T09:00:00Z')]).some(
                (r) => r.kind === 'imported',
            ),
        ).toBe(false);
    });
});

describe('messages written in ClickFix', () => {
    const at = '2026-12-31T09:00:00Z';
    const by = (kind: 'agent' | 'ai' | 'automation', name = '') =>
        connectedAuthor(
            t,
            out('a', at, {
                source: 'api',
                sent_by: 'api_key',
                connection_author: { system: 'clickfix', kind, id: null, name },
            }),
        );

    it('names the agent, or what wrote it', () => {
        expect(by('agent', 'Ali')).toBe('ClickFix · Ali');
        expect(by('agent')).toBe('ClickFix');
        expect(by('ai', 'Bot')).toMatch(/^ClickFix · ./);
        expect(by('automation')).toMatch(/^ClickFix · ./);
    });

    it('says nothing when the server does not', () => {
        expect(connectedAuthor(t, out('a', at))).toBe('');
        expect(senderKey(out('a', at, { sent_by: 'api_key' }))).toBe('api');
    });
});

describe('messages from the WhatsApp Business app', () => {
    const at = '2026-11-29T09:00:00Z';

    it('names who sent them', () => {
        expect(senderKey(out('a', at, { source: 'phone' }))).toBe('phone');
        expect(senderKey(out('a', at, { source: 'history' }))).toBe('history');
        expect(senderKey(out('a', at))).toBe('person');
        expect(senderKey(out('a', at, { sent_by: 'ai' }))).toBe('ai');
        expect(
            senderKey(out('a', at, { source: 'later' as Msg['source'] })),
        ).toBe('person');
        expect(fromPhone(out('a', at, { source: 'phone' }))).toBe(true);
    });

    it('puts no marker on a deleted one, its details still name the phone', () => {
        const gone = out('a', at, { source: 'phone', revoked_at: at });
        expect(fromPhone(gone)).toBe(false);
        expect(senderKey(gone)).toBe('phone');
    });

    it('says in one line that a message was deleted', () => {
        expect(
            messageSnippet(
                t,
                msg('a', at, { type: 'revoked', body: '', revoked_at: at }),
            ),
        ).toBe('Deleted message');
    });
});

describe('quotes', () => {
    it('maps a reply to the loaded message it quotes', () => {
        const rows = chat([
            out('a', '2026-11-29T09:00:00Z', { body: 'Kargonuz yolda' }),
            msg('b', '2026-11-29T09:01:00Z', {
                body: 'Teşekkürler',
                reply_to_wamid: 'wamid.a',
            }),
        ]);
        const b = rows.find(
            (r) => r.kind === 'message' && r.message.id === 'b',
        );
        expect(b).toMatchObject({
            quote: {
                wamid: 'wamid.a',
                messageId: 'a',
                from: 'you',
                text: 'Kargonuz yolda',
            },
        });
        expect(rowIndexOf(rows, 'a')).toBeGreaterThanOrEqual(0);
    });

    it('keeps a quote of a message that is not loaded', () => {
        const rows = chat([
            msg('b', '2026-11-29T09:01:00Z', { reply_to_wamid: 'wamid.zz' }),
        ]);
        const b = rows.find((r) => r.kind === 'message')!;
        expect(b).toMatchObject({
            quote: { wamid: 'wamid.zz', from: 'contact', text: '' },
        });
        expect((b as { quote: { messageId?: string } }).quote.messageId).toBe(
            undefined,
        );
    });

    it('quotes from the outbox and sends reply_to', () => {
        const item = outboxItem('o', '2026-11-29T09:05:00Z', {
            type: 'text',
            body: 'Yarın',
            replyTo: 'wamid.a',
        });
        const rows = chat(
            [msg('a', '2026-11-29T09:00:00Z', { body: 'Ne zaman?' })],
            {
                outbox: [item],
            },
        );
        expect(rows.find((r) => r.kind === 'outbox')).toMatchObject({
            quote: { messageId: 'a', from: 'contact', text: 'Ne zaman?' },
        });
        expect(replyBody(item)).toEqual({
            type: 'text',
            text: { body: 'Yarın' },
            reply_to: 'wamid.a',
        });
        expect(outboxSnippet(item)).toBe('Yarın');
    });

    it('describes media and templates in one line', () => {
        expect(
            messageSnippet(
                t,
                msg('p', '2026-11-29T09:00:00Z', {
                    type: 'image',
                    body: 'Fatura',
                }),
            ),
        ).toBe('Photo · Fatura');
        expect(
            messageSnippet(
                t,
                msg('v', '2026-11-29T09:00:00Z', { type: 'audio', body: '' }),
            ),
        ).toBe('Voice message');
    });
});

describe('reactions and message info', () => {
    it('keeps only reactions without a stored message as lines', () => {
        const rows = chat([
            out('a', '2026-11-29T09:00:00Z'),
            msg('r', '2026-11-29T09:01:00Z', {
                type: 'reaction',
                body: '👍',
                reaction: {
                    emoji: '👍',
                    target_message_id: 'a',
                    target_wamid: 'wamid.a',
                },
            }),
            msg('old', '2026-11-29T09:02:00Z', {
                type: 'reaction',
                body: '😂',
                reaction: {
                    emoji: '😂',
                    target_message_id: null,
                    target_wamid: 'wamid.gone',
                },
            }),
        ]);
        const lines = rows.flatMap((r) =>
            r.kind === 'reaction' ? [r.message.id] : [],
        );
        expect(lines).toEqual(['old']);
        expect(bubbles(rows).map((b) => b.id)).toEqual(['a']);
    });

    const by = { type: 'member' as const, member_id: 'u1', name: 'Mehmet' };
    const mine = {
        emoji: '❤️',
        direction: 'outbound' as const,
        by,
        at: '2026-11-29T09:00:00Z',
    };
    const theirs = {
        emoji: '👍',
        direction: 'inbound' as const,
        by: { type: 'contact' as const, name: 'Ayşe' },
        at: '2026-11-29T09:01:00Z',
    };

    it('builds the badge: the customer first, a count when both reacted', () => {
        expect(reactionBadge([])).toBeNull();
        expect(reactionBadge(null)).toBeNull();
        expect(reactionBadge([{ ...mine, emoji: '' }])).toBeNull();
        expect(reactionBadge([mine])).toEqual({ emojis: ['❤️'], count: 1 });
        expect(reactionBadge([mine, theirs])).toEqual({
            emojis: ['👍', '❤️'],
            count: 2,
        });
        expect(reactionBadge([mine, { ...theirs, emoji: '❤️' }])).toEqual({
            emojis: ['❤️'],
            count: 2,
        });
    });

    it('toggles and applies our own reaction', () => {
        expect(ownReaction([theirs])).toBe('');
        expect(ownReaction([mine, theirs])).toBe('❤️');
        expect(nextReaction('', '👍')).toBe('👍');
        expect(nextReaction('❤️', '👍')).toBe('👍');
        expect(nextReaction('👍', '👍')).toBe('');
        expect(withOwnReaction([mine, theirs], '😂', by, 'x')).toEqual([
            theirs,
            { emoji: '😂', direction: 'outbound', by, at: 'x' },
        ]);
        expect(withOwnReaction([mine, theirs], '', by, 'x')).toEqual([theirs]);
        const pages = [
            { data: [msg('a', '2026-11-29T09:00:00Z')] },
            { data: [msg('b', '2026-11-29T08:00:00Z')] },
        ];
        const next = reactInPages(pages, 'b', '👍', by, 'x');
        expect(next[0]).toBe(pages[0]);
        expect(next[1]!.data[0]!.reactions).toHaveLength(1);
    });

    it('names who reacted and labels the badge', () => {
        expect(reactorName(t, theirs, 'Ayşe Yılmaz', 'u1')).toBe('Ayşe');
        expect(reactorName(t, mine, 'Ayşe Yılmaz', 'u1')).toBe('You');
        expect(reactorName(t, mine, 'Ayşe Yılmaz', 'u2')).toBe('Mehmet');
        expect(
            reactorName(
                t,
                { ...mine, by: { type: 'system' } },
                'Ayşe Yılmaz',
                'u1',
            ),
        ).toBe('Automation');
        expect(reactionsLabel(t, [mine, theirs], 'Ayşe Yılmaz', 'u1')).toBe(
            'Reactions: 👍 Ayşe, ❤️ You',
        );
    });

    it('describes loose reactions', () => {
        const loose = (direction: 'inbound' | 'outbound', emoji: string) =>
            msg('r', '2026-11-29T09:00:00Z', {
                type: 'reaction',
                direction,
                body: emoji,
                reaction: {
                    emoji,
                    target_message_id: null,
                    target_wamid: 'w',
                },
            });
        expect(isLooseReaction(loose('inbound', '👍'))).toBe(true);
        expect(looseReactionText(t, loose('inbound', '👍'), 'Ayşe')).toBe(
            'Ayşe reacted 👍 to an earlier message',
        );
        expect(looseReactionText(t, loose('outbound', ''), 'Ayşe')).toBe(
            'You removed a reaction',
        );
    });

    it('gives the sent, delivered and read times', () => {
        expect(
            messageTimes(
                out('a', '2026-11-29T09:00:00Z', {
                    sent_at: '2026-11-29T09:00:01Z',
                    delivered_at: '2026-11-29T09:00:03Z',
                    read_at: null,
                }),
            ),
        ).toEqual({
            sent: '2026-11-29T09:00:01Z',
            delivered: '2026-11-29T09:00:03Z',
            read: undefined,
            failed: undefined,
        });
    });

    it('counts customer messages that arrived after leaving the bottom', () => {
        const list = [
            msg('a', '2026-11-29T09:00:00Z'),
            out('b', '2026-11-29T09:05:00Z'),
            msg('c', '2026-11-29T09:06:00Z'),
        ];
        expect(countNewSince(list, Date.parse('2026-11-29T09:01:00Z'))).toBe(1);
        expect(countNewSince(list, 0)).toBe(0);
    });
});

describe('tick status mapping', () => {
    it('maps every delivery state', () => {
        expect(ticks('sending')).toBe('clock');
        expect(ticks('held')).toBe('clock');
        expect(ticks('sent')).toBe('one');
        expect(ticks('delivered')).toBe('two');
        expect(ticks('read')).toBe('read');
        expect(ticks('failed')).toBe('failed');
        expect(ticks('cancelled')).toBe('failed');
        expect(ticks('received')).toBeNull();
    });
});

describe('window countdown', () => {
    const c = (msLeft: number | null) => ({
        window_open: msLeft !== null,
        window_expires_at:
            msLeft === null ? null : new Date(NOW + msLeft).toISOString(),
    });

    it('is open, closing within the hour, or closed', () => {
        const open = windowState(c(5 * 3600_000), NOW);
        expect(windowTone(open)).toBe('open');
        expect(windowTone(windowState(c(20 * 60_000), NOW))).toBe('closing');
        expect(windowTone(windowState(c(null), NOW))).toBe('closed');
        // An expiry in the past is closed even if the flag lags.
        expect(windowTone(windowState(c(-1000), NOW))).toBe('closed');
    });

    it('ticks faster at the end and reads as a duration', () => {
        expect(countdownTick(windowState(c(5 * 3600_000), NOW))).toBe(60_000);
        expect(countdownTick(windowState(c(5 * 60_000), NOW))).toBe(15_000);
        expect(formatDuration(3 * 3600_000 + 12 * 60_000, 'en')).toBe(
            '3 h 12 min',
        );
        expect(formatDuration(45 * 60_000, 'tr')).toBe('45 dk');
        expect(formatDuration(20_000, 'en')).toBe('<1 min');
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
        {
            type: 'BUTTONS',
            buttons: [
                { type: 'URL', text: 'Takip', url: 'https://x.co/t/{{1}}' },
            ],
        },
    ],
};

describe('template variables', () => {
    it('fills the preview live', () => {
        const view = definitionView(template, { body: { '1': 'Ayşe' } });
        expect(fillVariables(view.parsed.body, view.body ?? {})).toBe(
            'Merhaba Ayşe, kargonuz {{2}} ile yolda.',
        );
    });

    it('searches templates by name, language and category', () => {
        const list = [
            template,
            {
                ...template,
                id: 't2',
                name: 'spring_sale',
                category: 'MARKETING',
                language: 'en',
            },
        ];
        expect(
            browseTemplates(list, { q: 'order shipped' }).map((x) => x.id),
        ).toEqual(['t1']);
        expect(
            browseTemplates(list, { q: 'spring en' }).map((x) => x.id),
        ).toEqual(['t2']);
        expect(
            browseTemplates(list, { q: '', category: 'MARKETING' }).map(
                (x) => x.id,
            ),
        ).toEqual(['t2']);
    });
});

describe('inbox list', () => {
    it('maps the chips to the list query', () => {
        expect(chipFilters('all', { readAll: true, status: 'open' })).toEqual({
            assignee: 'all',
            status: 'open',
        });
        expect(
            chipFilters('unread', {
                readAll: false,
                status: 'open',
                q: ' ay ',
            }),
        ).toEqual({ assignee: 'me', status: 'open', unread: true, q: 'ay' });
        expect(
            chipFilters('unassigned', {
                readAll: true,
                status: 'all',
                tagId: 'g',
            }),
        ).toEqual({ assignee: 'unassigned', status: 'all', tagId: 'g' });
        expect(chipsFor(true)[0]).toBe('all');
        expect(chipsFor(false)).not.toContain('all');
    });

    it('offers a "window closing" chip that asks the API for window=closing', () => {
        expect(chipsFor(true)).toContain('closing');
        expect(chipsFor(false)).toContain('closing');
        expect(
            chipFilters('closing', { readAll: true, status: 'open' }),
        ).toEqual({ assignee: 'all', status: 'open', window: 'closing' });
        expect(
            chipFilters('closing', { readAll: false, status: 'open' }),
        ).toEqual({ assignee: 'me', status: 'open', window: 'closing' });
        expect(
            conversationQuery({ status: 'open', window: 'closing' }),
        ).toEqual({ status: 'open', window: 'closing' });
        // Other chips never send the parameter.
        expect(conversationQuery({ status: 'open' })).not.toHaveProperty(
            'window',
        );
    });

    it('previews the last message with ticks and a kind icon', () => {
        expect(
            rowPreview(t, {
                body: '',
                direction: 'outbound',
                status: 'read',
                type: 'image',
            }),
        ).toEqual({ ticks: 'read', icon: 'image', text: 'Photo' });
        expect(
            rowPreview(t, {
                body: '*Merhaba*  dünya',
                direction: 'inbound',
                status: 'received',
                type: 'text',
            }),
        ).toEqual({ ticks: null, icon: null, text: 'Merhaba dünya' });
        expect(rowPreview(t, null)).toEqual({
            ticks: null,
            icon: null,
            text: '',
        });
    });
});

describe('media helpers', () => {
    it('draws a stable waveform per message', () => {
        const a = waveform('m1', 30);
        expect(a).toHaveLength(30);
        expect(waveform('m1', 30)).toEqual(a);
        expect(waveform('m2', 30)).not.toEqual(a);
        expect(Math.min(...a)).toBeGreaterThanOrEqual(0.15);
        expect(Math.max(...a)).toBeLessThanOrEqual(1);
    });

    it('limits zoom and pan', () => {
        expect(clampZoom(0.5)).toBe(1);
        expect(clampZoom(9)).toBe(4);
        expect(panLimit(400, 1)).toBe(0);
        expect(panLimit(400, 2)).toBe(200);
        expect(fitMedia(undefined, 240)).toEqual({ width: 240, height: 180 });
        expect(fitMedia(0.2, 240).height).toBe(Math.round(240 * 1.33));
    });

    it('names files and voice notes', () => {
        expect(fileBadge('Fatura.pdf')).toBe('PDF');
        expect(fileBadge('rapor', 'application/vnd.ms-excel')).toBe('VND');
        expect(voiceMedia('file:///v.m4a', 1)).toEqual({
            uri: 'file:///v.m4a',
            filename: 'voice-1.m4a',
            mimeType: 'audio/mp4',
            kind: 'audio',
        });
    });
});

describe('chat colours', () => {
    it.each(['light', 'dark'] as const)(
        'keeps bubble text readable (%s)',
        (scheme) => {
            const p = chatPalette(scheme, palettes[scheme]);
            expect(contrast(p.onBubble, p.outBubble)).toBeGreaterThanOrEqual(
                4.5,
            );
            expect(contrast(p.onBubble, p.inBubble)).toBeGreaterThanOrEqual(
                4.5,
            );
            expect(contrast(p.onBubble, p.noteBg)).toBeGreaterThanOrEqual(4.5);
            expect(contrast(p.meta, p.outBubble)).toBeGreaterThanOrEqual(4.5);
            expect(contrast(p.meta, p.inBubble)).toBeGreaterThanOrEqual(4.5);
            expect(contrast(p.onPill, p.pill)).toBeGreaterThanOrEqual(4.5);
            expect(contrast(p.read, p.outBubble)).toBeGreaterThanOrEqual(3);
        },
    );
});

describe('native menus', () => {
    it('converts the kit items', () => {
        expect(
            menuActions([
                { id: 'a', title: 'A', checked: true },
                {
                    id: 'g',
                    title: '',
                    inline: true,
                    children: [{ id: 'b', title: 'B', destructive: true }],
                },
            ]),
        ).toEqual([
            {
                id: 'a',
                title: 'A',
                image: undefined,
                state: 'on',
                attributes: {
                    destructive: undefined,
                    disabled: undefined,
                    hidden: undefined,
                },
                subactions: undefined,
                displayInline: undefined,
            },
            {
                id: 'g',
                title: '',
                image: undefined,
                state: undefined,
                attributes: {
                    destructive: undefined,
                    disabled: undefined,
                    hidden: undefined,
                },
                subactions: [
                    {
                        id: 'b',
                        title: 'B',
                        image: undefined,
                        state: undefined,
                        attributes: {
                            destructive: true,
                            disabled: undefined,
                            hidden: undefined,
                        },
                        subactions: undefined,
                        displayInline: undefined,
                    },
                ],
                displayInline: true,
            },
        ]);
    });
});

describe('the room for the time in a bubble', () => {
    const only = (s: string) => [...s].every((c) => c === FIGURE_SPACE);

    it('is figure spaces only: nothing that could ever be drawn', () => {
        for (const time of ['00:00', '12:34', '9:05 PM', '21.39']) {
            const room = metaSpacer({ time, ticks: true, fontSize: 16 });
            expect(only(room)).toBe(true);
            expect(room).not.toMatch(/[0-9A-Za-z:]/);
        }
    });

    it('keeps more room for the ticks on our messages', () => {
        const theirs = metaSpacer({
            time: '12:34',
            ticks: false,
            fontSize: 16,
        });
        const ours = metaSpacer({ time: '12:34', ticks: true, fontSize: 16 });
        expect(ours.length).toBeGreaterThan(theirs.length);
        const offline = metaSpacer({
            time: '12:34',
            ticks: true,
            offline: true,
            fontSize: 16,
        });
        expect(offline.length).toBeGreaterThan(ours.length);
    });

    it('is at least as wide as the time, the ticks and a gap', () => {
        for (const fontSize of [14, 16, 17]) {
            for (const time of ['12:34', '09:41 AM']) {
                const room = metaSpacer({ time, ticks: true, fontSize });
                // Figure spaces are at least 0.55 em in SF and Roboto.
                expect(room.length * 0.55 * fontSize).toBeGreaterThanOrEqual(
                    metaTextWidth(time) + 18 + 6,
                );
            }
        }
    });

    it('grows with a longer, 12-hour time', () => {
        expect(
            metaSpacer({ time: '09:41 AM', ticks: false, fontSize: 16 }).length,
        ).toBeGreaterThan(
            metaSpacer({ time: '09:41', ticks: false, fontSize: 16 }).length,
        );
    });
});

describe('swipe to reply', () => {
    it('starts only after a clear move to the right', () => {
        const [left, right] = REPLY_SWIPE.activeOffsetX;
        expect(right).toBeGreaterThanOrEqual(20);
        // A swipe to the left never starts it.
        expect(left).toBeLessThanOrEqual(-1000);
    });

    it('gives up on a vertical move before it starts', () => {
        const [up, down] = REPLY_SWIPE.failOffsetY;
        expect(up).toBeGreaterThanOrEqual(-10);
        expect(down).toBeLessThanOrEqual(10);
        // Vertical scrolling fails it before a horizontal move starts it.
        expect(down).toBeLessThan(REPLY_SWIPE.activeOffsetX[1]);
    });

    it('follows the finger with friction, only to the right, up to a cap', () => {
        expect(replyDrag(-40)).toBe(0);
        expect(replyDrag(36)).toBeCloseTo(36 / REPLY_SWIPE.friction);
        expect(replyDrag(10_000)).toBe(REPLY_SWIPE.max);
    });

    it('replies only past the threshold', () => {
        const at = REPLY_SWIPE.threshold * REPLY_SWIPE.friction;
        expect(replyTriggered(at - 1)).toBe(false);
        expect(replyTriggered(at)).toBe(true);
    });
});

describe('messages WhatsApp passes on without their content', () => {
    const unsupported = (
        id: string,
        at: string,
        kind?: string | null,
        over = {},
    ) =>
        msg(id, at, {
            type: 'unsupported',
            body: '',
            ...(kind === undefined ? {} : { unsupported_kind: kind }),
            ...over,
        } as Partial<Msg>);
    const preview = (m: Msg) => rowPreview(t, m as never).text;

    it('names the kind, and says "unknown" for all it does not know', () => {
        const at = '2026-11-29T11:00:00Z';
        expect(preview(unsupported('a', at, 'revoke'))).toBe(
            'The customer deleted a message',
        );
        expect(preview(unsupported('a', at, 'poll_creation'))).toMatch(
            /sent a poll/,
        );
        expect(preview(unsupported('a', at, 'edit'))).toMatch(/edited/);
        for (const kind of [undefined, null, 'something_new'])
            expect(preview(unsupported('a', at, kind))).toBe(
                dictionaries.en.inbox.chat.customer.other,
            );
        // To be opened on the phone: its own text stays.
        expect(
            preview(
                unsupported('a', at, undefined, { placeholder: 'view_in_app' }),
            ),
        ).not.toBe(dictionaries.en.inbox.chat.customer.other);
    });

    it('a deletion or an edit is a line of its own, tied to no message', () => {
        const rows = chat([
            msg('m1', '2026-11-29T11:00:00Z', { body: 'One' }),
            unsupported('gone', '2026-11-29T11:00:10Z', 'revoke'),
            msg('m2', '2026-11-29T11:00:20Z', { body: 'Two' }),
            unsupported('poll', '2026-11-29T11:00:30Z', 'poll_creation'),
            unsupported('edit', '2026-11-29T11:00:40Z', 'edit'),
        ]);
        expect(
            rows.flatMap((r) =>
                'message' in r ? [[r.kind, r.message.id]] : [],
            ),
        ).toEqual([
            ['message', 'm1'],
            ['customer-notice', 'gone'],
            ['message', 'm2'],
            ['message', 'poll'],
            ['customer-notice', 'edit'],
        ]);
        // Notices are not unread, as on the server.
        expect(unreadIndex(rows, 3)).toBe(
            rows.findIndex((r) => 'message' in r && r.message.id === 'm1'),
        );
    });
});
