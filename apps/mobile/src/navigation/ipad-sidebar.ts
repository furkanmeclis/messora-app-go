import { useEffect } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

import { useTheme } from '@/design/theme';
import { captureError } from '@/reporting/reporter';
import { messoraNative, type SidebarPaint } from '../../modules/messora-native';

/**
 * The iPad sidebar. Off turns the tab bar's sidebar off: iPad then shows the
 * floating tab bar at the top in every orientation, as in portrait. Keep it
 * on unless a new iOS breaks the painting below.
 */
export const IPAD_SIDEBAR = true;

let reported = false;

/**
 * Paints the native sidebar with the theme's surface; iOS has no setting for
 * it and would draw its own material. Reports once a launch when the sidebar
 * is on screen but its views aren't found (a new iOS layout), and the
 * system look stays.
 */
export async function paintSidebar(color: string): Promise<SidebarPaint> {
    const paint = messoraNative?.paintSidebar;
    if (Platform.OS !== 'ios' || !IPAD_SIDEBAR || !paint) return 'unsupported';
    let status: SidebarPaint;
    try {
        status = await paint(color);
    } catch {
        status = 'not-found';
    }
    if (status === 'not-found' && !reported) {
        reported = true;
        void captureError(
            new Error(
                'iPad sidebar not found to paint; it keeps the system look',
            ),
        );
    }
    return status;
}

/** Keeps the sidebar in the theme: on theme changes and rotations. */
export function useSidebarPaint(): void {
    const { colors } = useTheme();
    const { width, height } = useWindowDimensions();
    useEffect(() => {
        void paintSidebar(colors.surface);
    }, [colors.surface, width, height]);
}

/** For tests. */
export function resetSidebarReport(): void {
    reported = false;
}
