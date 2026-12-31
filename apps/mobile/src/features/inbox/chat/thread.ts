import type { Schemas } from '@/api/client';
import type { Translate } from '@/i18n/translate';
import type { OutboxItem } from '@/outbox/outbox';

import {
    kindLabel,
    isNotice,
    unsupportedKind,
    unsupportedText,
    type TimelineItem,
} from '../format';
import { legacyTemplateName } from '../template-snapshot';
import { plainWhatsApp } from '../wa-format';
import { isLooseReaction } from './reactions';

type InboxMessage = Schemas['InboxMessage'];

/** Bubbles of one side closer than this share a group (one tail). */
export const GROUP_GAP_MS = 10 * 60_000;

/** The quoted message shown inside a reply's bubble. */
export type Quote = {
    /** The quoted message's wamid. */
    wamid: string;
    /** The loaded message it points to (tap to jump), if any. */
    messageId?: string;
    /** Who wrote the quoted message. */
    from: 'you' | 'contact';
    /** One line: the text, or the kind ("Photo") with its caption. */
    text: string;
    type?: string;
};

export type Bubble = {
    /** Starts a group: the bubble with the tail, more space above. */
    first: boolean;
    /** Ends a group. */
    last: boolean;
    quote?: Quote;
};

export type ChatRow =
    | { kind: 'day'; key: string; label: string }
    | { kind: 'unread'; key: string; count: number }
    /** Where the chat transferred from the phone ends. */
    | { kind: 'imported'; key: string }
    | ({
          kind: 'message';
          key: string;
          at: number;
          message: InboxMessage;
      } & Bubble)
    | ({ kind: 'outbox'; key: string; at: number; item: OutboxItem } & Bubble)
    | {
          kind: 'note';
          key: string;
          at: number;
          note: Schemas['ConversationNote'];
      }
    | {
          kind: 'event';
          key: string;
          at: number;
          event: Schemas['ConversationEvent'];
      }
    | {
          /**
           * A reaction whose message is not in the history (older than
           * it): a compact line. Other reactions are on their bubble.
           */
          kind: 'reaction';
          key: string;
          at: number;
          message: InboxMessage;
      }
    | {
          /**
           * Something the customer did to a message (deleted, edited, pinned
           * it). WhatsApp does not say to which one, so it is a line of its
           * own and never tied to a bubble.
           */
          kind: 'customer-notice';
          key: string;
          at: number;
          message: InboxMessage;
      };

/** One line describing a message (quotes, the reply bar, previews). */
export function messageSnippet(t: Translate, m: InboxMessage): string {
    const unsupported = unsupportedKind(m);
    if (unsupported) return unsupportedText(t, unsupported);
    if (m.type === 'template') {
        const name =
            m.template?.name ?? legacyTemplateName(m.body) ?? undefined;
        const body = m.template?.body?.text?.trim();
        return body
            ? plainWhatsApp(body).replace(/\s+/g, ' ')
            : name
              ? `${kindLabel(t, 'template')}: ${name}`
              : kindLabel(t, 'template');
    }
    const body = plainWhatsApp(m.body ?? '')
        .replace(/\s+/g, ' ')
        .trim();
    if (m.type === 'text') return body;
    if (m.type === 'audio' || m.type === 'sticker') return kindLabel(t, m.type);
    return body ? `${kindLabel(t, m.type)} · ${body}` : kindLabel(t, m.type);
}

/** The text of an outbox item, for its bubble and quotes. */
export function outboxSnippet(item: OutboxItem): string {
    const p = item.payload;
    switch (p.type) {
        case 'text':
            return p.body;
        case 'media':
            return p.media.caption || p.media.filename;
        default:
            return p.preview;
    }
}

/** The wamid an item quotes (messages and outbox items). */
function quotedWamid(row: ChatRow): string | undefined {
    if (row.kind === 'message') return row.message.reply_to_wamid ?? undefined;
    if (row.kind === 'outbox') {
        const p = row.item.payload;
        return p.type === 'text' || p.type === 'media' ? p.replyTo : undefined;
    }
    return undefined;
}

/** Whether m says that it was written in the WhatsApp Business app; a
 * deleted message says only that. */
export function fromPhone(
    m: Pick<InboxMessage, 'source' | 'revoked_at'>,
): boolean {
    return m.source === 'phone' && !m.revoked_at;
}

/** Whether m was edited and is still there. */
export function isEdited(
    m: Pick<InboxMessage, 'edited_at' | 'revoked_at'>,
): boolean {
    return Boolean(m.edited_at) && !m.revoked_at;
}

/** Who wrote a message in ClickFix ("ClickFix · Ali"), if it was written
 * there; servers before the connection do not say. */
export function connectedAuthor(
    t: Translate,
    m: Pick<InboxMessage, 'connection_author'>,
): string {
    const a = m.connection_author;
    if (!a) return '';
    const who =
        a.kind === 'ai'
            ? t('inbox.infoSheet.ai')
            : a.name ||
              (a.kind === 'automation' ? t('inbox.infoSheet.automation') : '');
    return who ? `ClickFix · ${who}` : 'ClickFix';
}

/** Who sent one of our messages (a key of `inbox.infoSheet`). */
export function senderKey(m: Pick<InboxMessage, 'source' | 'sent_by'>) {
    if (m.sent_by === 'ai' || m.source === 'ai') return 'ai';
    if (m.source === 'phone') return 'phone';
    if (m.source === 'history') return 'history';
    if (m.source === 'automation') return 'automation';
    if (m.source === 'campaign') return 'campaign';
    if (m.sent_by === 'api_key' || m.source === 'api') return 'api';
    return 'person';
}

/** Builds the quote for a reply from the loaded messages. */
export function quoteFor(
    t: Translate,
    wamid: string,
    byWamid: Map<string, InboxMessage>,
): Quote {
    const m = byWamid.get(wamid);
    if (!m) return { wamid, from: 'contact', text: '' };
    return {
        wamid,
        messageId: m.id,
        from: m.direction === 'outbound' ? 'you' : 'contact',
        text: messageSnippet(t, m),
        type: m.type,
    };
}

function side(row: ChatRow): 'in' | 'out' | null {
    if (row.kind === 'outbox') return 'out';
    if (row.kind === 'message')
        return row.message.direction === 'outbound' ? 'out' : 'in';
    return null;
}

/**
 * Where the "N unread messages" line goes: before the oldest of the last
 * `unread` customer messages. Returns its index in `rows`, or -1.
 */
export function unreadIndex(rows: ChatRow[], unread: number): number {
    if (unread <= 0) return -1;
    let seen = 0;
    for (let i = rows.length - 1; i >= 0; i--) {
        const r = rows[i]!;
        // Notices (a deletion, an edit) are not unread, as on the server.
        if (r.kind === 'message' && r.message.direction === 'inbound') {
            seen++;
            if (seen === unread) return i;
        }
    }
    // Fewer customer messages loaded than unread: the line goes on top.
    return seen > 0 ? rows.findIndex((r) => r.kind === 'message') : -1;
}

/**
 * The chat's rows, oldest first, from the timeline (messages, notes,
 * events and the outbox with day lines): consecutive bubbles of one side
 * are grouped (the first has the tail), replies carry their quote,
 * reactions are on their bubble (only those whose message is not stored
 * become a compact line of their own), the "unread messages" line sits
 * before the first message the person has not seen, and one line says where
 * the chat transferred from the phone ends.
 */
export function buildChat(
    timeline: TimelineItem[],
    t: Translate,
    opts: { unread?: number } = {},
): ChatRow[] {
    const byWamid = new Map<string, InboxMessage>();
    for (const it of timeline)
        if (it.kind === 'message' && it.message.wamid)
            byWamid.set(it.message.wamid, it.message);

    const rows: ChatRow[] = [];
    for (const it of timeline) {
        switch (it.kind) {
            case 'day':
                rows.push(it);
                break;
            case 'note':
            case 'event':
                rows.push(it);
                break;
            case 'message':
                if (it.message.type === 'reaction') {
                    // A reaction to a stored message is drawn on it.
                    if (isLooseReaction(it.message))
                        rows.push({ ...it, kind: 'reaction' });
                } else if (isNotice(it.message))
                    rows.push({ ...it, kind: 'customer-notice' });
                else rows.push({ ...it, first: true, last: true });
                break;
            case 'outbox':
                rows.push({ ...it, first: true, last: true });
                break;
        }
    }

    // Groups: same side, no line in between, close in time.
    for (let i = 0; i < rows.length; i++) {
        const r = rows[i]!;
        if (r.kind !== 'message' && r.kind !== 'outbox') continue;
        const prev = rows[i - 1];
        if (
            prev &&
            (prev.kind === 'message' || prev.kind === 'outbox') &&
            side(prev) === side(r) &&
            r.at - prev.at < GROUP_GAP_MS
        ) {
            r.first = false;
            prev.last = false;
        }
        const wamid = quotedWamid(r);
        if (wamid) r.quote = quoteFor(t, wamid, byWamid);
    }

    const imported = rows.findLastIndex(
        (r) =>
            (r.kind === 'message' ||
                r.kind === 'reaction' ||
                r.kind === 'customer-notice') &&
            r.message.source === 'history',
    );
    if (imported >= 0)
        insertLine(rows, imported + 1, { kind: 'imported', key: 'imported' });
    const at = unreadIndex(rows, opts.unread ?? 0);
    if (at >= 0)
        insertLine(rows, at, {
            kind: 'unread',
            key: 'unread',
            count: opts.unread ?? 0,
        });
    return rows;
}

/** Puts a line at rows[at]; it breaks the group around it. */
function insertLine(rows: ChatRow[], at: number, line: ChatRow) {
    rows.splice(at, 0, line);
    const below = rows[at + 1];
    if (below && (below.kind === 'message' || below.kind === 'outbox'))
        below.first = true;
    const above = rows[at - 1];
    if (above && (above.kind === 'message' || above.kind === 'outbox'))
        above.last = true;
}

/** The index of a message's row, to scroll to a quoted message. */
export function rowIndexOf(rows: ChatRow[], messageId: string): number {
    return rows.findIndex(
        (r) => r.kind === 'message' && r.message.id === messageId,
    );
}

/** Rows that stick to the top while scrolling (the day lines). */
export function stickyIndices(rows: ChatRow[]): number[] {
    const out: number[] = [];
    rows.forEach((r, i) => {
        if (r.kind === 'day') out.push(i);
    });
    return out;
}

/** The FlashList item type, so bubbles recycle among bubbles. */
export function rowType(r: ChatRow): string {
    if (r.kind === 'message')
        return `${r.message.direction}-${r.message.template ? 'template' : r.message.type}`;
    return r.kind;
}

export type Times = {
    sent?: string;
    delivered?: string;
    read?: string;
    failed?: string;
};

/** Message info: when it was sent, delivered and read. */
export function messageTimes(m: InboxMessage): Times {
    return {
        sent:
            m.sent_at ??
            (m.direction === 'outbound' ? undefined : m.occurred_at),
        delivered: m.delivered_at ?? undefined,
        read: m.read_at ?? undefined,
        failed: m.failed_at ?? undefined,
    };
}

/**
 * Customer messages that arrived after `since` (when the person scrolled
 * up from the bottom), for the jump-to-latest badge.
 */
export function countNewSince(messages: InboxMessage[], since: number): number {
    if (!since) return 0;
    let n = 0;
    for (const m of messages)
        if (
            m.direction === 'inbound' &&
            Date.parse(m.occurred_at || m.created_at) > since
        )
            n++;
    return n;
}
