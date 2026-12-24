import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { AppState, Platform, useWindowDimensions } from 'react-native';

import { breakpoints } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { captureError } from '@/reporting/reporter';
import { messoraNative, type SidebarPaint } from '../../modules/messora-native';

/**
 * The iPad sidebar. Off turns the tab bar's sidebar off: iPad then shows the
 * floating tab bar at the top in every orientation, as in portrait. Keep it
 * on unless a new iOS breaks the painting below.
 */
export const IPAD_SIDEBAR = true;

/**
 * When the painting is tried again while the sidebar isn't found: the native
 * tabs mount after the first screen, on a slow start seconds later.
 */
export const SIDEBAR_RETRIES = [2_000, 5_000, 10_000];

let reported = false;

/**
 * Paints the native sidebar with the theme's surface; iOS has no setting for
 * it and would draw its own material.
 */
export async function paintSidebar(color: string): Promise<SidebarPaint> {
    const paint = messoraNative?.paintSidebar;
    if (Platform.OS !== 'ios' || !IPAD_SIDEBAR || !paint) return 'unsupported';
    try {
        return await paint(color);
    } catch {
        return 'not-found';
    }
}

/**
 * Paints the sidebar and tries again while it isn't found. Only a sidebar
 * that should be on screen and stays missing is reported, once a launch (a
 * new iOS layout; the system look stays): on an iPad, in a window wide enough
 * for it, with the app in front. A screen over the tabs, a phone and a narrow
 * window have no sidebar to find. Returns how to stop.
 */
export function keepSidebarPainted(color: string, width: number): () => void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const attempt = async (n: number) => {
        const status = await paintSidebar(color);
        if (stopped || status !== 'not-found') return;
        if (n < SIDEBAR_RETRIES.length) {
            timer = setTimeout(() => void attempt(n + 1), SIDEBAR_RETRIES[n]);
            return;
        }
        const expected =
            Platform.OS === 'ios' &&
            Platform.isPad &&
            width >= breakpoints.expanded &&
            AppState.currentState === 'active';
        if (!expected || reported) return;
        reported = true;
        void captureError(
            new Error(
                'iPad sidebar not found to paint; it keeps the system look',
            ),
        );
    };
    void attempt(0);
    return () => {
        stopped = true;
        if (timer) clearTimeout(timer);
    };
}

/**
 * Keeps the sidebar in the theme while the tabs are the screen in front: on
 * theme changes, rotations and coming back from a conversation.
 */
export function useSidebarPaint(): void {
    const { colors } = useTheme();
    const { width, height } = useWindowDimensions();
    useFocusEffect(
        useCallback(
            () => keepSidebarPainted(colors.surface, width),
            // The height too: a rotation rebuilds the sidebar.
            // eslint-disable-next-line react-hooks/exhaustive-deps
            [colors.surface, width, height],
        ),
    );
}

/** For tests. */
export function resetSidebarReport(): void {
    reported = false;
}
