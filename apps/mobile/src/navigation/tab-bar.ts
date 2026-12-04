import { useFocusEffect } from 'expo-router';
import { useCallback, useSyncExternalStore } from 'react';

/**
 * Whether the native tab bar is away. A screen that puts its own bar at the
 * bottom (the contacts selection) hides it while it is in front; the tabs
 * layout reads it.
 */
let holders = 0;
const listeners = new Set<() => void>();

function change(by: number) {
    holders += by;
    listeners.forEach((l) => l());
}

export function useTabBarHidden(): boolean {
    return useSyncExternalStore(
        (l) => {
            listeners.add(l);
            return () => listeners.delete(l);
        },
        () => holders > 0,
    );
}

/** Hides the tab bar while `on` and the screen has the focus. */
export function useHideTabBar(on: boolean) {
    useFocusEffect(
        useCallback(() => {
            if (!on) return;
            change(1);
            return () => change(-1);
        }, [on]),
    );
}
