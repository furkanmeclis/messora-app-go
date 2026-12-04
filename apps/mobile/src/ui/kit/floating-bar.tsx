import type { LucideIcon } from 'lucide-react-native';
import {
    ActivityIndicator,
    Platform,
    Pressable,
    Text,
    View,
} from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { systemReduceMotion } from '@/design/motion';
import { useTheme } from '@/design/theme';

import { systemType } from './type';

/** Room a list needs under its last row while the bar is there. */
export const FLOATING_BAR_SPACE = 88;

export type BarAction = {
    key: string;
    /** One short word: it stands under the icon. */
    label: string;
    icon: LucideIcon;
    onPress: () => void;
    disabled?: boolean;
    destructive?: boolean;
    /** The full name for screen readers, when the label is shortened. */
    accessibilityLabel?: string;
    testID?: string;
};

/**
 * A bar of icon actions floating over a list's lower edge, for what can be
 * done with the selected rows. Put it last in the screen's root view. The
 * tab bar must be away while it is open (`useHideTabBar`).
 */
export function FloatingBar({
    actions,
    label,
    busy,
    testID,
}: {
    actions: readonly BarAction[];
    /** The bar's name for screen readers. */
    label: string;
    /** An action is running: the icons wait. */
    busy?: boolean;
    testID?: string;
}) {
    const insets = useSafeAreaInsets();
    const { colors, elevation, spacing } = useTheme();
    if (!actions.length) return null;
    return (
        <Animated.View
            testID={testID}
            entering={FadeInDown.duration(200).reduceMotion(systemReduceMotion)}
            exiting={FadeOutDown.duration(140).reduceMotion(systemReduceMotion)}
            pointerEvents="box-none"
            style={{
                position: 'absolute',
                left: spacing.md,
                right: spacing.md,
                // Android's tab screens already end above the system bar.
                bottom:
                    Platform.OS === 'ios'
                        ? Math.max(insets.bottom, spacing.md)
                        : spacing.md,
                alignItems: 'center',
            }}
        >
            <View
                role="toolbar"
                accessibilityLabel={label}
                style={[
                    elevation.high,
                    {
                        flexDirection: 'row',
                        width: '100%',
                        maxWidth: 460,
                        padding: 6,
                        borderRadius: 24,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.surfaceRaised,
                    },
                ]}
            >
                {actions.map((a) => (
                    <BarButton key={a.key} action={a} busy={busy} />
                ))}
                {busy ? (
                    <View
                        pointerEvents="none"
                        style={{
                            position: 'absolute',
                            top: 0,
                            right: 0,
                            bottom: 0,
                            left: 0,
                            alignItems: 'center',
                            justifyContent: 'center',
                        }}
                    >
                        <ActivityIndicator color={colors.primary} />
                    </View>
                ) : null}
            </View>
        </Animated.View>
    );
}

function BarButton({ action: a, busy }: { action: BarAction; busy?: boolean }) {
    const { colors } = useTheme();
    const Icon = a.icon;
    const off = Boolean(a.disabled || busy);
    const color = a.destructive ? colors.danger : colors.text;
    return (
        <Pressable
            testID={a.testID}
            role="button"
            accessibilityLabel={a.accessibilityLabel ?? a.label}
            accessibilityState={{ disabled: off, busy }}
            disabled={off}
            onPress={a.onPress}
            android_ripple={{ color: colors.border, borderless: true }}
            style={({ pressed }) => ({
                flex: 1,
                minHeight: 56,
                paddingVertical: 6,
                paddingHorizontal: 2,
                gap: 3,
                borderRadius: 18,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: busy ? 0.25 : a.disabled ? 0.35 : 1,
                backgroundColor:
                    pressed && Platform.OS === 'ios'
                        ? colors.surfaceSunken
                        : 'transparent',
            })}
        >
            <Icon
                color={a.destructive ? colors.danger : colors.primary}
                size={22}
            />
            <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                maxFontSizeMultiplier={1.2}
                style={[systemType.caption2, { color, fontWeight: '600' }]}
            >
                {a.label}
            </Text>
        </Pressable>
    );
}
