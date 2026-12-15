import type { InboxMessage } from '@/lib/types';

/** A side's current reaction on a message (the API's MessageReaction). */
export type MessageReaction = InboxMessage['reactions'][number];

/** The quick reactions of the message menu, as in WhatsApp. */
export const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'] as const;

/** Statuses after which a message never reached WhatsApp. */
const UNSENT = new Set([
    'pending',
    'sending',
    'failed',
    'skipped',
    'cancelled',
    'held',
]);

/**
 * Whether we can react to m: it reached WhatsApp (has a wamid) and was not
 * deleted there, is not a reaction itself, and the customer service window is open (a reaction is
 * a free-form message).
 */
export function canReact(m: InboxMessage, windowOpen: boolean): boolean {
    return (
        windowOpen &&
        !!m.wamid &&
        m.type !== 'reaction' &&
        !m.revoked_at &&
        !(m.direction === 'outbound' && UNSENT.has(m.status))
    );
}

/** The business's current reaction on a message, if any. */
export function ownReaction(reactions: MessageReaction[]): string | undefined {
    return reactions.find((r) => r.direction === 'outbound')?.emoji;
}

/**
 * The reactions with ours replaced by emoji ('' removes it), for the
 * optimistic update. The customer's reaction stays first.
 */
export function withOwnReaction(
    reactions: MessageReaction[],
    emoji: string,
    by: MessageReaction['by'],
    at: string,
): MessageReaction[] {
    const rest = reactions.filter((r) => r.direction !== 'outbound');
    if (!emoji) return rest;
    return [...rest, { emoji, direction: 'outbound', by, at }];
}

/**
 * What the badge under a bubble shows: the distinct emojis in order and,
 * when both sides reacted, how many reactions there are.
 */
export function reactionBadge(
    reactions: MessageReaction[],
): { emojis: string[]; count: number } | null {
    if (reactions.length === 0) return null;
    const emojis = [...new Set(reactions.map((r) => r.emoji))];
    return { emojis, count: reactions.length };
}
