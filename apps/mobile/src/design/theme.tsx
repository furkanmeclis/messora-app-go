import {
    createContext,
    useContext,
    useLayoutEffect,
    useMemo,
    type ReactNode,
} from 'react';
import { Appearance, Platform, useColorScheme } from 'react-native';

import { usePreferences } from '@/preferences/preferences';

import { withAccent } from './color';
import {
    elevation,
    motion,
    palettes,
    radius,
    spacing,
    typography,
    type ColorScheme,
    type Palette,
} from './tokens';

export type Theme = {
    scheme: ColorScheme;
    colors: Palette;
    spacing: typeof spacing;
    radius: typeof radius;
    typography: typeof typography;
    elevation: typeof elevation;
    motion: typeof motion;
};

export function makeTheme(scheme: ColorScheme, accent?: string | null): Theme {
    return {
        scheme,
        colors: withAccent(palettes[scheme], accent, scheme),
        spacing,
        radius,
        typography,
        elevation,
        motion,
    };
}

const ThemeContext = createContext<Theme>(makeTheme('light'));

/**
 * Light or dark following the system unless the person chose one in
 * Settings; the workspace accent (if any) replaces Messora's indigo.
 */
export function ThemeProvider({
    children,
    accent,
}: {
    children: ReactNode;
    accent?: string | null;
}) {
    const system = useColorScheme();
    const { preferences } = usePreferences();
    // The system draws sheets, menus, the tab bar, the keyboard and pickers:
    // they follow the choice too, not the phone's own setting.
    useLayoutEffect(() => {
        Appearance.setColorScheme(
            preferences.theme === 'system' ? 'auto' : preferences.theme,
        );
    }, [preferences.theme]);
    const scheme: ColorScheme =
        preferences.theme === 'system'
            ? system === 'dark'
                ? 'dark'
                : 'light'
            : preferences.theme;
    const theme = useMemo(() => makeTheme(scheme, accent), [scheme, accent]);
    return (
        <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>
    );
}

/**
 * The clock and battery on iOS. The native screens decide there and ignore
 * `<StatusBar>`: a screen without its own style follows the phone's setting,
 * so a light app on a dark phone got white on white. Set on the root stack,
 * whose screens hold all the others. Android follows `<StatusBar>`.
 */
export function statusBarOptions(scheme: ColorScheme): {
    statusBarStyle?: 'light' | 'dark';
} {
    return Platform.OS === 'ios'
        ? { statusBarStyle: scheme === 'dark' ? 'light' : 'dark' }
        : {};
}

export function useTheme(): Theme {
    return useContext(ThemeContext);
}
