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
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFonts } from 'expo-font';
import * as Linking from 'expo-linking';
import {
    DarkTheme,
    DefaultTheme,
    Stack,
    ThemeProvider as NavigationTheme,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import {
    useCallback,
    useEffect,
    useMemo,
    useState,
    type ReactNode,
} from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { QueryProvider } from '@/api/query';
import { UpdateGate } from '@/app-update/update-gate';
import { LockGate } from '@/auth/biometric';
import { ThemeProvider, useTheme } from '@/design/theme';
import { I18nProvider } from '@/i18n/i18n';
import { PreferencesProvider, usePreferences } from '@/preferences/preferences';
import {
    AnimatedSplash,
    chooseSplashMode,
    type SplashMode,
} from '@/ui/animated-splash';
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

/** When the launch animation last played (src/ui/animated-splash.tsx). */
const SPLASH_SHOWN_KEY = 'messora.splash.lastShownAt';

function Shell({
    fontsReady,
    onReady,
}: {
    fontsReady: boolean;
    /** The first screen can show: the launch animation may leave. */
    onReady: () => void;
}) {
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
    // The launch animation hides the native splash on its first layout.
    useEffect(() => {
        if (ready) onReady();
    }, [ready, onReady]);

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

/**
 * The launch animation's mode: short when the app opened from a push or a
 * link, or the animation played less than ten minutes ago. Known only
 * asynchronously, so the splash starts in full mode and speeds up.
 */
function useSplashMode(): SplashMode {
    const [mode, setMode] = useState<SplashMode>('full');
    useEffect(() => {
        let alive = true;
        void Promise.all([
            AsyncStorage.getItem(SPLASH_SHOWN_KEY).catch(() => null),
            Linking.getInitialURL().catch(() => null),
            Notifications.getLastNotificationResponseAsync().catch(() => null),
        ]).then(([shown, url, response]) => {
            if (!alive) return;
            const at = Number(shown);
            setMode(
                chooseSplashMode({
                    lastShownAt: shown && Number.isFinite(at) ? at : null,
                    fromLink: Boolean(url) || Boolean(response),
                }),
            );
        });
        return () => {
            alive = false;
        };
    }, []);
    return mode;
}

export default function RootLayout() {
    const [appReady, setAppReady] = useState(false);
    const [splashDone, setSplashDone] = useState(false);
    const splashMode = useSplashMode();
    const onReady = useCallback(() => setAppReady(true), []);
    const onSplashDone = useCallback(() => {
        setSplashDone(true);
        AsyncStorage.setItem(SPLASH_SHOWN_KEY, String(Date.now())).catch(
            () => undefined,
        );
    }, []);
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
                                            <UpdateGate onBlocking={onReady}>
                                                <LockGate>
                                                    <Shell
                                                        fontsReady={
                                                            fontsLoaded ||
                                                            Boolean(fontError)
                                                        }
                                                        onReady={onReady}
                                                    />
                                                </LockGate>
                                            </UpdateGate>
                                        </ToastProvider>
                                    </I18nProvider>
                                </BrandedTheme>
                            </WorkspaceProvider>
                        </QueryProvider>
                    </PreferencesProvider>
                </KeyboardProvider>
            </SafeAreaProvider>
            {!splashDone && (
                <AnimatedSplash
                    ready={appReady}
                    mode={splashMode}
                    onDone={onSplashDone}
                />
            )}
        </GestureHandlerRootView>
    );
}
