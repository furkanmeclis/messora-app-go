import * as Haptics from 'expo-haptics';
import { useMemo } from 'react';

import { usePreferences } from '@/preferences/preferences';

/** Haptic feedback that respects the person's setting. */
export function useHaptics() {
    const { preferences } = usePreferences();
    const on = preferences.haptics;
    return useMemo(
        () => ({
            selection: () => {
                if (on) Haptics.selectionAsync().catch(() => undefined);
            },
            tap: () => {
                if (on)
                    Haptics.impactAsync(
                        Haptics.ImpactFeedbackStyle.Light,
                    ).catch(() => undefined);
            },
            success: () => {
                if (on)
                    Haptics.notificationAsync(
                        Haptics.NotificationFeedbackType.Success,
                    ).catch(() => undefined);
            },
            warning: () => {
                if (on)
                    Haptics.notificationAsync(
                        Haptics.NotificationFeedbackType.Warning,
                    ).catch(() => undefined);
            },
            error: () => {
                if (on)
                    Haptics.notificationAsync(
                        Haptics.NotificationFeedbackType.Error,
                    ).catch(() => undefined);
            },
        }),
        [on],
    );
}
