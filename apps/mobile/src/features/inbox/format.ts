import type { Schemas } from '@/api/client';
import type { MessageKey, Translate } from '@/i18n/translate';
import type { OutboxItem } from '@/outbox/outbox';

import { legacyTemplateName } from './template-snapshot';
import { plainWhatsApp } from './wa-format';

type Conversation = Schemas['Conversation'];
type InboxMessage = Schemas['InboxMessage'];
type Note = Schemas['ConversationNote'];
type ConversationEvent = Schemas['ConversationEvent'];

const KINDS = new Set([
    'text',
    'image',
    'video',
    'audio',
    'document',
    'sticker',
    'location',
    'contacts',
    'template',
    'interactive',
    'reaction',
    'button',
    'revoked',
    'media_placeholder',
]);

export function kindLabel(t: Translate, type: string): string {
    return t(
        (KINDS.has(type)
            ? `inbox.kind.${type}`
            : 'inbox.kind.unknown') as MessageKey,
    );
}

/** What an `unsupported` message was, as far as there is a text of its own. */
const UNSUPPORTED = [
    'revoke',
    'edit',
    'pin',
    'keep_in_chat',
    'poll_update',
    'poll_creation',
    'gif',
    'group_invite',
] as const;

type UnsupportedKind = (typeof UNSUPPORTED)[number] | 'other';

/** Only events: not unread, nobody has to answer them (docs/WHATSAPP.md). */
const NOTICES: ReadonlySet<UnsupportedKind> = new Set([
    'revoke',
    'edit',
    'pin',
    'keep_in_chat',
    'poll_update',
]);

type MaybeUnsupported = {
    type: string;
    placeholder?: string | null;
    unsupported_kind?: string | null;
};

/**
 * What a message was that WhatsApp passed on without its content; `other` for
 * a kind that is new, or a server that does not say. Null for other types and
 * messages that are to be opened on the phone, which have their own text.
 */
export function unsupportedKind(m: MaybeUnsupported): UnsupportedKind | null {
    if (m.type !== 'unsupported' || m.placeholder) return null;
    return UNSUPPORTED.find((k) => k === m.unsupported_kind) ?? 'other';
}

/** Whether m only says that something happened to another message. */
export function isNotice(m: MaybeUnsupported): boolean {
    const kind = unsupportedKind(m);
    return kind !== null && NOTICES.has(kind);
}

export function unsupportedText(t: Translate, kind: UnsupportedKind): string {
    return t(`inbox.chat.customer.${kind}`);
}

/** One line for the conversation list. */
export function previewText(
    t: Translate,
    last: Conversation['last_message'],
): string {
    if (!last) return '';
    const unsupported = unsupportedKind(last);
    if (unsupported) return unsupportedText(t, unsupported);
    if (last.type === 'template') {
        const name = legacyTemplateName(last.body) ?? last.body;
        return name
            ? `${kindLabel(t, 'template')}: ${name}`
            : kindLabel(t, 'template');
    }
    const body = plainWhatsApp(last.body ?? '')
        .replace(/\s+/g, ' ')
        .trim();
    if (last.type === 'text') return body;
    return body
        ? `${kindLabel(t, last.type)} · ${body}`
        : kindLabel(t, last.type);
}

export type WindowState =
    { open: true; expiresAt: number; msLeft: number } | { open: false };

/** WhatsApp's 24-hour customer service window. */
export function windowState(
    c: Pick<Conversation, 'window_open' | 'window_expires_at'>,
    now: number,
): WindowState {
    const at = c.window_expires_at ? Date.parse(c.window_expires_at) : NaN;
    if (!c.window_open || !Number.isFinite(at) || at <= now)
        return { open: false };
    return { open: true, expiresAt: at, msLeft: at - now };
}

/** How urgent the window is: closing within the hour, or closed. */
export function windowTone(w: WindowState): 'open' | 'closing' | 'closed' {
    if (!w.open) return 'closed';
    return w.msLeft < 60 * 60_000 ? 'closing' : 'open';
}

/** How often the countdown re-renders: each minute, every 15 s at the end. */
export function countdownTick(w: WindowState): number {
    return w.open && w.msLeft < 10 * 60_000 ? 15_000 : 60_000;
}

/** "3 h 12 min", "45 min", "<1 min" (compact, both languages). */
export function formatDuration(ms: number, locale: string): string {
    const min = Math.floor(ms / 60_000);
    const unitH = locale.startsWith('tr') ? 'sa' : 'h';
    const unitM = locale.startsWith('tr') ? 'dk' : 'min';
    if (min < 1) return `<1 ${unitM}`;
    const h = Math.floor(min / 60);
    const m = min % 60;
    if (h === 0) return `${m} ${unitM}`;
    return m ? `${h} ${unitH} ${m} ${unitM}` : `${h} ${unitH}`;
}

function startOfDay(ms: number): number {
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
}

/** List times: 14:05 today, "Yesterday", a weekday this week, else a date. */
export function timeLabel(
    t: Translate,
    iso: string,
    now: number,
    intl: string,
): string {
    const at = Date.parse(iso);
    if (!Number.isFinite(at)) return '';
    const today = startOfDay(now);
    if (at >= today)
        return new Intl.DateTimeFormat(intl, {
            hour: '2-digit',
            minute: '2-digit',
        }).format(at);
    if (at >= today - 86_400_000) return t('common.yesterday');
    if (at >= today - 6 * 86_400_000)
        return new Intl.DateTimeFormat(intl, { weekday: 'short' }).format(at);
    return new Intl.DateTimeFormat(intl, {
        day: 'numeric',
        month: 'short',
    }).format(at);
}

export function clockTime(iso: string, intl: string): string {
    const at = Date.parse(iso);
    if (!Number.isFinite(at)) return '';
    return new Intl.DateTimeFormat(intl, {
        hour: '2-digit',
        minute: '2-digit',
    }).format(at);
}

function dayLabel(t: Translate, at: number, now: number, intl: string) {
    const today = startOfDay(now);
    if (at >= today) return t('inbox.thread.today');
    if (at >= today - 86_400_000) return t('inbox.thread.yesterday');
    return new Intl.DateTimeFormat(intl, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year:
            new Date(at).getFullYear() === new Date(now).getFullYear()
                ? undefined
                : 'numeric',
    }).format(at);
}

export type TimelineItem =
    | { kind: 'day'; key: string; label: string }
    | { kind: 'message'; key: string; at: number; message: InboxMessage }
    | { kind: 'note'; key: string; at: number; note: Note }
    | { kind: 'event'; key: string; at: number; event: ConversationEvent }
    | { kind: 'outbox'; key: string; at: number; item: OutboxItem };

/** Messages of every loaded page, each once (pages may overlap). */
export function mergeMessages(pages: InboxMessage[][]): InboxMessage[] {
    const seen = new Set<string>();
    const out: InboxMessage[] = [];
    for (const page of pages)
        for (const m of page) {
            if (seen.has(m.id)) continue;
            seen.add(m.id);
            out.push(m);
        }
    return out;
}

/**
 * The thread: messages, internal notes, assignment events and messages
 * still in the outbox, oldest first, with a day line before each new day.
 * Notes and events older than the oldest loaded message wait until that
 * page is loaded, so scrolling back never shows them out of place.
 */
export function buildTimeline(
    input: {
        messages: InboxMessage[];
        notes?: Note[];
        events?: ConversationEvent[];
        outbox?: OutboxItem[];
        complete?: boolean;
    },
    t: Translate,
    now: number,
    intl: string,
): TimelineItem[] {
    const msgAt = (m: InboxMessage) =>
        Date.parse(m.occurred_at || m.created_at);
    const oldest = input.messages.length
        ? Math.min(...input.messages.map(msgAt))
        : -Infinity;
    const keep = (at: number) => input.complete || at >= oldest;
    const items: Exclude<TimelineItem, { kind: 'day' }>[] = [
        ...input.messages.map((m) => ({
            kind: 'message' as const,
            key: `m:${m.id}`,
            at: msgAt(m),
            message: m,
        })),
        ...(input.notes ?? [])
            .map((n) => ({
                kind: 'note' as const,
                key: `n:${n.id}`,
                at: Date.parse(n.created_at),
                note: n,
            }))
            .filter((n) => keep(n.at)),
        ...(input.events ?? [])
            .map((e) => ({
                kind: 'event' as const,
                key: `e:${e.id}`,
                at: Date.parse(e.created_at),
                event: e,
            }))
            .filter((e) => keep(e.at)),
    ];
    items.sort((a, b) => a.at - b.at || a.key.localeCompare(b.key));
    // Unsent messages always stay at the bottom, in the order typed.
    for (const i of [...(input.outbox ?? [])].sort((a, b) =>
        a.createdAt.localeCompare(b.createdAt),
    ))
        items.push({
            kind: 'outbox',
            key: `o:${i.id}`,
            at: Date.parse(i.createdAt),
            item: i,
        });
    const out: TimelineItem[] = [];
    let day = -1;
    for (const it of items) {
        const at = it.at;
        const d = startOfDay(at);
        if (d !== day) {
            day = d;
            out.push({
                kind: 'day',
                key: `d:${d}`,
                label: dayLabel(t, at, now, intl),
            });
        }
        out.push(it);
    }
    return out;
}

/** Text shown for an assignment or status event. */
export function eventText(t: Translate, e: ConversationEvent): string {
    const actor =
        e.actor_name ??
        (e.actor_type === 'system'
            ? t('inbox.events.system')
            : t('inbox.events.someone'));
    switch (e.kind) {
        case 'assigned':
            return e.assignee && e.actor_name === e.assignee.name
                ? t('inbox.events.assignedSelf', { name: e.assignee.name })
                : t('inbox.events.assigned', {
                      actor,
                      name: e.assignee?.name ?? t('inbox.events.someone'),
                  });
        case 'unassigned':
            return t('inbox.events.unassigned', { actor });
        case 'closed':
            return t('inbox.events.closed', { actor });
        case 'reopened':
            return t('inbox.events.reopened', { actor });
        default:
            return t(`inbox.events.${e.kind}` as MessageKey);
    }
}

/** Delivery ticks: one (sent), two (delivered), two coloured (read). */
export function ticks(
    status: InboxMessage['status'],
): 'clock' | 'one' | 'two' | 'read' | 'failed' | null {
    switch (status) {
        case 'pending':
        case 'sending':
        case 'held':
        case 'deferred':
        case 'unknown':
            return 'clock';
        case 'sent':
            return 'one';
        case 'delivered':
            return 'two';
        case 'read':
            return 'read';
        case 'failed':
        case 'cancelled':
        case 'skipped':
            return 'failed';
        default:
            return null;
    }
}
