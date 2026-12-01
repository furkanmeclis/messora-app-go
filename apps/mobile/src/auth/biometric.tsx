import * as LocalAuthentication from 'expo-local-authentication';
import { Lock } from 'lucide-react-native';
import {
    useCallback,
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import type { Translate } from '@/i18n/translate';
import { usePreferences } from '@/preferences/preferences';
import { MAX_FONT_SCALE, NativeButton, systemType } from '@/ui/kit';
import { MessoraMark } from '@/ui/logo';

/** Time in the background after which the app locks again. */
export const RELOCK_AFTER_MS = 60_000;

export type BiometricSupport = {
    available: boolean;
    kind: 'face' | 'fingerprint' | 'other';
};

export async function biometricSupport(): Promise<BiometricSupport> {
    try {
        const [hardware, enrolled, types] = await Promise.all([
            LocalAuthentication.hasHardwareAsync(),
            LocalAuthentication.isEnrolledAsync(),
            LocalAuthentication.supportedAuthenticationTypesAsync(),
        ]);
        const kind = types.includes(
            LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION,
        )
            ? 'face'
            : types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)
              ? 'fingerprint'
              : 'other';
        return { available: hardware && enrolled, kind };
    } catch {
        return { available: false, kind: 'other' };
    }
}

/** "Face ID", "Touch ID", "fingerprint"… for prompts and settings. */
export function biometricName(t: Translate, kind: BiometricSupport['kind']) {
    if (Platform.OS === 'ios')
        return kind === 'face' ? t('auth.faceId') : t('auth.touchId');
    return kind === 'fingerprint'
        ? t('auth.fingerprint')
        : t('auth.biometrics');
}

export function useBiometricSupport(): BiometricSupport | null {
    const [support, setSupport] = useState<BiometricSupport | null>(null);
    useEffect(() => {
        let alive = true;
        void biometricSupport().then((s) => alive && setSupport(s));
        return () => {
            alive = false;
        };
    }, []);
    return support;
}

export async function authenticate(prompt: string, cancel: string) {
    const res = await LocalAuthentication.authenticateAsync({
        promptMessage: prompt,
        cancelLabel: cancel,
        disableDeviceFallback: false,
    });
    return res.success;
}

/** Whether the app should be locked after `away` ms in the background. */
export function shouldRelock(away: number): boolean {
    return away >= RELOCK_AFTER_MS;
}

/**
 * With biometric unlock on, covers the app on start and after a minute in
 * the background until the person unlocks it. The content stays mounted
 * underneath (no reload), and the cover hides it from the app switcher.
 */
export function LockGate({ children }: { children: ReactNode }) {
    const { preferences, ready } = usePreferences();
    const enabled = preferences.biometricLock;
    // 'pending' until the stored preferences are known (cold start).
    const [phase, setPhase] = useState<'pending' | 'locked' | 'open'>(
        'pending',
    );
    if (ready && phase === 'pending') setPhase(enabled ? 'locked' : 'open');
    const leftAt = useRef<number | null>(null);
    const t = useT();
    const { colors, spacing } = useTheme();
    const insets = useSafeAreaInsets();
    const locked = enabled && phase === 'locked';

    const unlock = useCallback(() => {
        authenticate(t('auth.unlockPrompt'), t('common.cancel'))
            .catch(() => false)
            .then((ok) => {
                if (ok) setPhase('open');
            });
    }, [t]);

    useEffect(() => {
        if (!enabled) return;
        const sub = AppState.addEventListener('change', (state) => {
            if (state === 'background') leftAt.current = Date.now();
            if (state === 'active' && leftAt.current !== null) {
                if (shouldRelock(Date.now() - leftAt.current))
                    setPhase('locked');
                leftAt.current = null;
            }
        });
        return () => sub.remove();
    }, [enabled]);

    useEffect(() => {
        if (locked) unlock();
    }, [locked, unlock]);

    return (
        <View style={{ flex: 1 }}>
            {children}
            {locked ? (
                <View
                    testID="lock-screen"
                    accessibilityViewIsModal
                    style={{
                        ...StyleSheet.absoluteFill,
                        backgroundColor: colors.background,
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: spacing.lg,
                        padding: spacing.xl,
                        paddingTop: insets.top,
                    }}
                >
                    <MessoraMark size={64} title={t('common.appName')} />
                    <Lock color={colors.textMuted} size={22} />
                    <Text
                        role="heading"
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.title,
                            { color: colors.text, textAlign: 'center' },
                        ]}
                    >
                        {t('auth.lockedTitle')}
                    </Text>
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.body,
                            { color: colors.textMuted, textAlign: 'center' },
                        ]}
                    >
                        {t('auth.lockedBody')}
                    </Text>
                    <NativeButton
                        testID="unlock"
                        label={t('auth.unlock')}
                        onPress={unlock}
                    />
                </View>
            ) : null}
        </View>
    );
}
