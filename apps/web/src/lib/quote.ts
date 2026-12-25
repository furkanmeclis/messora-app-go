import { canReact } from './reactions.ts';
import { senderOf, type Sender } from './sender.ts';
import type { InboxMessage } from './types.ts';

/**
 * Quoted replies, as in WhatsApp: a free-form message can quote an earlier
 * message of the conversation. The API takes the quoted message's WhatsApp
 * id (`reply_to`) and returns it as `reply_to_wamid`; Meta delivers it as
 * the message's `context`.
 */

/** The longest snippet a quote shows; the bubble clamps it to two lines. */
export const SNIPPET_MAX = 160;

/** What a quote shows of the quoted message. */
export type Quote = {
    id: string;
    wamid: string;
    direction: InboxMessage['direction'];
    /** Who wrote it, for our own messages. */
    sender?: Sender;
    /** The message type (text, image, template …). */
    type: string;
    /** The text, collapsed to one line and shortened; '' when it has none. */
    snippet: string;
    /** The media's file name, for documents without a caption. */
    filename?: string;
};

/** Message types a quote names when there is no text to show. */
const MEDIA = new Set(['image', 'video', 'audio', 'document', 'sticker']);

/** Whether the type is media (the quote shows an icon and its kind). */
export function isMediaType(type: string): boolean {
    return MEDIA.has(type);
}

/**
 * Whether we can reply to m with a quote: as for reactions, it reached
 * WhatsApp (it has a wamid), is not a reaction and the 24-hour window is
 * open (a quoted reply is a free-form message; templates carry no quote).
 */
export function canQuote(m: InboxMessage, windowOpen: boolean): boolean {
    return canReact(m, windowOpen);
}

/** text collapsed to one line and cut at max characters with an ellipsis. */
export function snippetOf(text: string, max = SNIPPET_MAX): string {
    const one = text.replace(/\s+/g, ' ').trim();
    // By grapheme, so an emoji sequence is never cut in half.
    const chars = Array.from(
        new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(one),
        (x) => x.segment,
    );
    if (chars.length <= max) return one;
    return (
        chars
            .slice(0, max - 1)
            .join('')
            .trimEnd() + '…'
    );
}

/** The quote of m: who wrote it (me: the signed-in member) and what it says. */
export function quoteOf(m: InboxMessage, me = ''): Quote | null {
    if (!m.wamid) return null;
    // A template's body is a placeholder ([template] name); quote its text.
    const text =
        m.type === 'template'
            ? (m.template?.body?.text ?? m.template?.name ?? '')
            : (m.body ?? '');
    return {
        id: m.id,
        wamid: m.wamid,
        direction: m.direction,
        ...(m.direction === 'outbound' ? { sender: senderOf(m, me) } : {}),
        type: m.type,
        snippet: snippetOf(text),
        ...(m.media?.filename ? { filename: m.media.filename } : {}),
    };
}

/** The loaded messages by WhatsApp id, to resolve quotes. */
export function byWamid(
    messages: readonly InboxMessage[],
): Map<string, InboxMessage> {
    const out = new Map<string, InboxMessage>();
    for (const m of messages) if (m.wamid) out.set(m.wamid, m);
    return out;
}

/**
 * What the reply sends along: the quoted message's wamid for free-form
 * messages; nothing for templates, which cannot quote.
 */
export function replyTarget(
    type: string,
    quote: Pick<Quote, 'wamid'> | null | undefined,
): { reply_to: string } | Record<string, never> {
    if (!quote || type === 'template' || type === 'reaction') return {};
    return { reply_to: quote.wamid };
}

/** A wamid as Meta issues them (no spaces or controls), within the API's limit. */
export function validWamid(s: string): boolean {
    return /^[\w.+/=:-]{1,200}$/.test(s);
}
