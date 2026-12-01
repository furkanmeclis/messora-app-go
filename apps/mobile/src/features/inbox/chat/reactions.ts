import type { Schemas } from '@/api/client';
import type { Translate } from '@/i18n/translate';

type InboxMessage = Schemas['InboxMessage'];
export type MessageReaction = Schemas['MessageReaction'];

/** Quick reactions offered in the message menu (WhatsApp's six). */
export const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'] as const;

/**
 * The badge under a bubble, as WhatsApp draws it: the emojis of both
 * sides (the customer's first, one per distinct emoji) and the number of
 * reactions when both sides reacted. Null without reactions.
 */
export type ReactionBadge = {
    emojis: string[];
    /** Shown when greater than one. */
    count: number;
};

/** The reactions that count, the customer's first. */
export function sortedReactions(
    reactions: readonly MessageReaction[] | null | undefined,
): MessageReaction[] {
    return (reactions ?? [])
        .filter((r) => r.emoji.trim() !== '')
        .sort(
            (a, b) =>
                (a.direction === 'inbound' ? 0 : 1) -
                (b.direction === 'inbound' ? 0 : 1),
        );
}

export function reactionBadge(
    reactions: readonly MessageReaction[] | null | undefined,
): ReactionBadge | null {
    const list = sortedReactions(reactions);
    if (list.length === 0) return null;
    const emojis: string[] = [];
    for (const r of list) if (!emojis.includes(r.emoji)) emojis.push(r.emoji);
    return { emojis, count: list.length };
}

/** The business's current reaction on a message ('' for none). */
export function ownReaction(
    reactions: readonly MessageReaction[] | null | undefined,
): string {
    return (
        (reactions ?? []).find((r) => r.direction === 'outbound')?.emoji ?? ''
    );
}

/**
 * What picking an emoji sends: the same emoji again removes the reaction
 * (an empty emoji), another one replaces it.
 */
export function nextReaction(current: string, picked: string): string {
    return current && current === picked ? '' : picked;
}

/**
 * The reactions after the business reacted with `emoji` (optimistic):
 * the outbound entry is replaced, or removed for an empty emoji. The
 * customer's reaction stays.
 */
export function withOwnReaction(
    reactions: readonly MessageReaction[] | null | undefined,
    emoji: string,
    by: MessageReaction['by'],
    at: string,
): MessageReaction[] {
    const rest = (reactions ?? []).filter((r) => r.direction !== 'outbound');
    return emoji
        ? [...rest, { emoji, direction: 'outbound', by, at }]
        : [...rest];
}

/** Applies `withOwnReaction` to one message in the thread's pages. */
export function reactInPages<P extends { data: InboxMessage[] }>(
    pages: readonly P[],
    messageId: string,
    emoji: string,
    by: MessageReaction['by'],
    at: string,
): P[] {
    return pages.map((p) =>
        p.data.some((m) => m.id === messageId)
            ? {
                  ...p,
                  data: p.data.map((m) =>
                      m.id === messageId
                          ? {
                                ...m,
                                reactions: withOwnReaction(
                                    m.reactions,
                                    emoji,
                                    by,
                                    at,
                                ),
                            }
                          : m,
                  ),
              }
            : p,
    );
}

/** Who reacted, for the badge's label and the reactions sheet. */
export function reactorName(
    t: Translate,
    r: MessageReaction,
    contactName: string,
    myId?: string,
): string {
    if (r.direction === 'inbound') return r.by.name || contactName;
    if (r.by.type === 'member' && myId && r.by.member_id === myId)
        return t('inbox.chat.you');
    if (r.by.type === 'system')
        return r.by.name || t('inbox.chat.reactedBySystem');
    return r.by.name || t('inbox.chat.you');
}

/** The badge's accessibility label: "Reactions: 👍 Ayşe, ❤️ You". */
export function reactionsLabel(
    t: Translate,
    reactions: readonly MessageReaction[] | null | undefined,
    contactName: string,
    myId?: string,
): string {
    const list = sortedReactions(reactions);
    return `${t('inbox.chat.reactions')}: ${list
        .map((r) => `${r.emoji} ${reactorName(t, r, contactName, myId)}`)
        .join(', ')}`;
}

/**
 * Whether a reaction message stays in the thread as a line of its own:
 * only when its target is not stored (the API leaves the others out and
 * shows them on their message).
 */
export function isLooseReaction(m: InboxMessage): boolean {
    return m.type === 'reaction' && !m.reaction?.target_message_id;
}

/** The compact line for a reaction whose message is not in the history. */
export function looseReactionText(
    t: Translate,
    m: InboxMessage,
    contactName: string,
): string {
    const emoji = (m.reaction?.emoji ?? m.body ?? '').trim();
    if (m.direction === 'outbound')
        return emoji
            ? t('inbox.chat.reactedYou', { emoji })
            : t('inbox.chat.reactionRemovedYou');
    return emoji
        ? t('inbox.chat.reacted', { name: contactName, emoji })
        : t('inbox.chat.reactionRemoved', { name: contactName });
}
