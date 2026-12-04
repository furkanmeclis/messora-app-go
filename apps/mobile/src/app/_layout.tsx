import {
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
} from '@expo-google-fonts/inter';
import {
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { useFonts } from 'expo-font';
import {
    DarkTheme,
    DefaultTheme,
    Stack,
    ThemeProvider as NavigationTheme,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useMemo, type ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { QueryProvider } from '@/api/query';
import { LockGate } from '@/auth/biometric';
import { ThemeProvider, useTheme } from '@/design/theme';
import { I18nProvider } from '@/i18n/i18n';
import { PreferencesProvider, usePreferences } from '@/preferences/preferences';
import { ToastProvider } from '@/ui/kit';
import { useWorkspaceBrand } from '@/workspace/brand';
import { WorkspaceProvider, useWorkspaces } from '@/workspace/workspaces';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Theme with the active workspace's accent. */
function BrandedTheme({ children }: { children: ReactNode }) {
    const { active } = useWorkspaces();
    const brand = useWorkspaceBrand(active);
    return <ThemeProvider accent={brand?.accent}>{children}</ThemeProvider>;
}

function Shell({ fontsReady }: { fontsReady: boolean }) {
    const { ready: prefsReady } = usePreferences();
    const { ready: workspacesReady } = useWorkspaces();
    const { colors, scheme } = useTheme();
    const ready = fontsReady && prefsReady && workspacesReady;
    // The bar's glass buttons and search field follow this, not our colours.
    const navigation = useMemo(() => {
        const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
        return {
            ...base,
            colors: {
                ...base.colors,
                primary: colors.primary,
                background: colors.background,
                card: colors.background,
                text: colors.text,
                border: colors.border,
            },
        };
    }, [scheme, colors]);

    useEffect(() => {
        SystemUI.setBackgroundColorAsync(colors.background).catch(
            () => undefined,
        );
    }, [colors.background]);
    useEffect(() => {
        if (ready) SplashScreen.hideAsync().catch(() => undefined);
    }, [ready]);

    if (!ready) return null;
    return (
        <NavigationTheme value={navigation}>
            <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
            <Stack
                screenOptions={{
                    headerShown: false,
                    contentStyle: { backgroundColor: colors.background },
                }}
            >
                <Stack.Screen name="(app)" />
                <Stack.Screen name="sign-in" />
                {/* The header is on from the start: a modal can't switch
                    it on later without remounting the screen. */}
                <Stack.Screen
                    name="workspace/add"
                    options={{ presentation: 'modal', headerShown: true }}
                />
            </Stack>
        </NavigationTheme>
    );
}

export default function RootLayout() {
    const [fontsLoaded, fontError] = useFonts({
        Inter_400Regular,
        Inter_500Medium,
        Inter_600SemiBold,
        Inter_700Bold,
        PlusJakartaSans_700Bold,
        PlusJakartaSans_800ExtraBold,
    });
    return (
        <GestureHandlerRootView style={{ flex: 1 }}>
            <SafeAreaProvider>
                <KeyboardProvider>
                    <PreferencesProvider>
                        <QueryProvider>
                            <WorkspaceProvider>
                                <BrandedTheme>
                                    <I18nProvider>
                                        <ToastProvider>
                                            <LockGate>
                                                <Shell
                                                    fontsReady={
                                                        fontsLoaded ||
                                                        Boolean(fontError)
                                                    }
                                                />
                                            </LockGate>
                                        </ToastProvider>
                                    </I18nProvider>
                                </BrandedTheme>
                            </WorkspaceProvider>
                        </QueryProvider>
                    </PreferencesProvider>
                </KeyboardProvider>
            </SafeAreaProvider>
        </GestureHandlerRootView>
    );
}
