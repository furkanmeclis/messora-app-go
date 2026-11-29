import { CircleAlert, CircleCheck, Info } from 'lucide-react-native';
import {
    createContext,
    useCallback,
    useContext,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useHaptics } from '@/design/haptics';
import { systemReduceMotion } from '@/design/motion';
import { useTheme } from '@/design/theme';

import { Text } from './text';

export type ToastTone = 'info' | 'success' | 'error';
type Toast = { id: number; message: string; tone: ToastTone };

type Ctx = { show: (message: string, tone?: ToastTone) => void };

const ToastContext = createContext<Ctx>({ show: () => undefined });

const DURATION = 3500;

/**
 * Short confirmations at the bottom of the screen. Each is announced to
 * screen readers, and errors and successes come with a haptic.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
    const [toasts, setToasts] = useState<Toast[]>([]);
    const next = useRef(1);
    const haptics = useHaptics();

    const show = useCallback(
        (message: string, tone: ToastTone = 'info') => {
            const id = next.current++;
            setToasts((list) => [...list.slice(-2), { id, message, tone }]);
            AccessibilityInfo.announceForAccessibility(message);
            if (tone === 'success') haptics.success();
            if (tone === 'error') haptics.error();
            setTimeout(
                () => setToasts((list) => list.filter((t) => t.id !== id)),
                DURATION,
            );
        },
        [haptics],
    );
    const value = useMemo(() => ({ show }), [show]);
    return (
        <ToastContext.Provider value={value}>
            {children}
            <ToastViewport toasts={toasts} />
        </ToastContext.Provider>
    );
}

function ToastViewport({ toasts }: { toasts: Toast[] }) {
    const insets = useSafeAreaInsets();
    const { colors, radius, spacing, elevation } = useTheme();
    const icons = { info: Info, success: CircleCheck, error: CircleAlert };
    const tint = {
        info: colors.primary,
        success: colors.success,
        error: colors.danger,
    };
    return (
        <View
            pointerEvents="box-none"
            style={[styles.viewport, { bottom: insets.bottom + 72 }]}
        >
            {toasts.map((toast) => {
                const Icon = icons[toast.tone];
                return (
                    <Animated.View
                        key={toast.id}
                        entering={FadeInUp.duration(200).reduceMotion(
                            systemReduceMotion,
                        )}
                        exiting={FadeOutDown.duration(160).reduceMotion(
                            systemReduceMotion,
                        )}
                        role="alert"
                        style={[
                            elevation.medium,
                            styles.toast,
                            {
                                backgroundColor: colors.surfaceRaised,
                                borderColor: colors.border,
                                borderRadius: radius.xl,
                                padding: spacing.md,
                                gap: spacing.sm,
                            },
                        ]}
                    >
                        <Icon color={tint[toast.tone]} size={20} />
                        <Text variant="label" style={{ flex: 1 }}>
                            {toast.message}
                        </Text>
                    </Animated.View>
                );
            })}
        </View>
    );
}

export function useToast(): Ctx {
    return useContext(ToastContext);
}

const styles = StyleSheet.create({
    viewport: {
        position: 'absolute',
        left: 16,
        right: 16,
        alignItems: 'center',
        gap: 8,
    },
    toast: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: StyleSheet.hairlineWidth,
        maxWidth: 520,
        width: '100%',
    },
});
