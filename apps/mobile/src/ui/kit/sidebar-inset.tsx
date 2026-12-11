import { useMemo, type ReactNode } from 'react';
import { View } from 'react-native';
import {
    SafeAreaInsetsContext,
    useSafeAreaInsets,
} from 'react-native-safe-area-context';

/**
 * Keeps a tab's screens clear of the iPad sidebar and of the notch in
 * landscape. With the tab bar shown as a sidebar (iPadOS 26, and the iPad
 * app on a Mac) the sidebar floats over the screen and UIKit adds its width
 * to the tab's left safe area. Native headers follow that; React Native
 * views are laid out from x = 0 and slid under the sidebar.
 *
 * expo-router's native tabs give every tab its own SafeAreaProvider,
 * measured on the tab's native view, so `useSafeAreaInsets()` here already
 * holds the sidebar's width. The body is padded by the left and right
 * insets, and the children see left and right as 0 so nothing pads twice.
 * Pass it to a tab's stack as `<Stack screenLayout={sidebarInsetLayout}>`.
 *
 * (The first attempt compared that provider with a nested one; both read
 * the same tab-level insets, so the padding was always 0.)
 */
export function SidebarInset({ children }: { children: ReactNode }) {
    const insets = useSafeAreaInsets();
    const inner = useMemo(() => ({ ...insets, left: 0, right: 0 }), [insets]);
    return (
        <View
            style={{
                flex: 1,
                paddingLeft: insets.left,
                paddingRight: insets.right,
            }}
        >
            <SafeAreaInsetsContext.Provider value={inner}>
                {children}
            </SafeAreaInsetsContext.Provider>
        </View>
    );
}

/** `screenLayout` for a tab's stack: keeps its screens clear of the sidebar. */
export function sidebarInsetLayout({ children }: { children: ReactNode }) {
    return <SidebarInset>{children}</SidebarInset>;
}
