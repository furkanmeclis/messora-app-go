import { Host, type UniversalHostProps } from '@expo/ui';

import { useTheme } from '@/design/theme';

/**
 * The root of every Expo UI tree (SwiftUI on iOS, Jetpack Compose on
 * Android). It follows the app's light or dark choice and seeds the native
 * controls with the brand accent: the SwiftUI tint, and a Material 3
 * palette generated from it on Android.
 */
export function NativeHost(props: UniversalHostProps) {
    const { colors, scheme } = useTheme();
    return <Host colorScheme={scheme} seedColor={colors.primary} {...props} />;
}
