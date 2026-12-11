import type { ReactNode } from 'react';
import { Platform, View } from 'react-native';
import {
    SafeAreaFrameContext,
    SafeAreaInsetsContext,
    SafeAreaProvider,
    useSafeAreaFrame,
    useSafeAreaInsets,
} from 'react-native-safe-area-context';

/**
 * Keeps a tab's screens clear of the iPad sidebar. With the tab bar shown
 * as a sidebar (iPadOS 26, and the iPad app on a Mac) the sidebar floats
 * over the screen and UIKit adds its width to the screen's left safe area.
 * Native headers and SwiftUI views follow that; React Native views do not,
 * and lists and split views slid under the sidebar.
 *
 * A provider inside the screen reads the screen's own safe area, the body
 * is padded by its left and right insets, and the children get the app's
 * insets back, so `useSafeAreaInsets()` reads the same as before. Pass it
 * to a tab's stack as `<Stack screenLayout={sidebarInsetLayout}>`.
 */
export function SidebarInset({ children }: { children: ReactNode }) {
    const insets = useSafeAreaInsets();
    const frame = useSafeAreaFrame();
    return (
        <SafeAreaProvider style={{ flex: 1 }}>
            <Padded insets={insets} frame={frame}>
                {children}
            </Padded>
        </SafeAreaProvider>
    );
}

function Padded({
    insets,
    frame,
    children,
}: {
    insets: ReturnType<typeof useSafeAreaInsets>;
    frame: ReturnType<typeof useSafeAreaFrame>;
    children: ReactNode;
}) {
    const screen = useSafeAreaInsets();
    return (
        <View
            style={{
                flex: 1,
                paddingLeft: Math.max(0, screen.left - insets.left),
                paddingRight: Math.max(0, screen.right - insets.right),
            }}
        >
            <SafeAreaInsetsContext.Provider value={insets}>
                <SafeAreaFrameContext.Provider value={frame}>
                    {children}
                </SafeAreaFrameContext.Provider>
            </SafeAreaInsetsContext.Provider>
        </View>
    );
}

/** `screenLayout` for a tab's stack: `SidebarInset` on iPad, nothing elsewhere. */
export const sidebarInsetLayout =
    Platform.OS === 'ios' && Platform.isPad
        ? ({ children }: { children: ReactNode }) => (
              <SidebarInset>{children}</SidebarInset>
          )
        : undefined;
