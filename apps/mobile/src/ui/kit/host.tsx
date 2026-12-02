import { Host, type UniversalHostProps } from '@expo/ui';
import { useMemo } from 'react';
import { Platform } from 'react-native';

import { useTheme } from '@/design/theme';

import { materialOverrides } from './android-logic';

/**
 * The root of every Expo UI tree (SwiftUI on iOS, Jetpack Compose on
 * Android). It follows the app's light or dark choice and seeds the native
 * controls with the brand accent: the SwiftUI tint on iOS. On Android the
 * seed turns off the wallpaper's dynamic colour, and `materialOverrides`
 * sets the Material 3 roles from the app's palette (the seeded palette
 * alone has a pink tertiary and greyish containers).
 */
export function NativeHost(props: UniversalHostProps) {
    const { colors, scheme } = useTheme();
    const overrides = useMemo(
        () =>
            Platform.OS === 'android'
                ? materialOverrides(colors, scheme)
                : undefined,
        [colors, scheme],
    );
    return (
        <Host
            colorScheme={scheme}
            seedColor={colors.primary}
            {...(overrides ? { colorOverrides: overrides } : null)}
            {...props}
        />
    );
}
