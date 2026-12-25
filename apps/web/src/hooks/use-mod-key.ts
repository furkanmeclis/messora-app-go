import { useCallback, useSyncExternalStore } from 'react';

const never = () => () => {};
const isApple = () =>
    /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);

/**
 * Writes a shortcut with the key this computer has: "⌘K" on Apple, "Ctrl+K"
 * elsewhere (and while rendering on the server, which cannot know).
 */
export function useModKey(): (key: string) => string {
    const apple = useSyncExternalStore(never, isApple, () => false);
    return useCallback(
        (key: string) => (apple ? `⌘${key}` : `Ctrl+${key}`),
        [apple],
    );
}
