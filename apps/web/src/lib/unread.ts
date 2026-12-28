/**
 * Pure helpers of the menu's unread count (hooks/use-unread-conversations.ts).
 */

/** The page title with the unread count in front, without an old one. */
export function titleWithCount(title: string, badge: string): string {
    const plain = title.replace(/^\(\d+\+?\) /, '');
    return badge ? `(${badge}) ${plain}` : plain;
}

/** How long the first event waits for others. */
export const SOON = 400;
/** While events keep coming, the count is read this often at most. */
export const EVERY = 3_000;
/** The same in a tab nobody looks at (only its title shows the count). */
export const EVERY_HIDDEN = 10_000;

/** How long to wait before the count is read again (ms). */
export function readIn(now: number, last: number, hidden: boolean): number {
    return Math.max(SOON, last + (hidden ? EVERY_HIDDEN : EVERY) - now);
}

/** Whether an event can change how many conversations are unread. */
export function changesUnread(type: string, resynced: string): boolean {
    return type === 'conversation.updated' || type === resynced;
}
