/**
 * Swipe right to reply. The pan only starts after a clear move to the
 * right and fails as soon as the finger moves up or down, so the thread's
 * vertical scroll always wins (Android's list hardly scrolled before,
 * because any 10 pt sideways wobble grabbed the touch).
 */
export const REPLY_SWIPE = {
    /** Starts after 24 pt to the right; never to the left. */
    activeOffsetX: [-1000, 24] as [number, number],
    /** Fails after 10 pt up or down, before it has started. */
    failOffsetY: [-10, 10] as [number, number],
    /** The bubble follows the finger at this fraction. */
    friction: 1.8,
    /** How far the bubble moves before letting go replies. */
    threshold: 52,
    /** The bubble stops here. */
    max: 76,
};

/** How far the bubble moves for the finger's horizontal travel. */
export function replyDrag(translationX: number): number {
    const d = Math.max(0, translationX) / REPLY_SWIPE.friction;
    return Math.min(REPLY_SWIPE.max, d);
}

/** Whether letting go here replies. */
export function replyTriggered(translationX: number): boolean {
    return replyDrag(translationX) >= REPLY_SWIPE.threshold;
}
