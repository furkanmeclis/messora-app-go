import type { LucideIcon } from 'lucide-react-native';
import {
    ActivityIndicator,
    StyleSheet,
    View,
    type StyleProp,
    type ViewStyle,
} from 'react-native';

import { useHaptics } from '@/design/haptics';
import { useTheme } from '@/design/theme';
import { minTouchTarget, type Palette } from '@/design/tokens';

import { PressableScale } from './pressable';
import { Text } from './text';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export type ButtonProps = {
    label: string;
    onPress?: () => void;
    variant?: ButtonVariant;
    size?: 'md' | 'lg';
    icon?: LucideIcon;
    loading?: boolean;
    disabled?: boolean;
    /** Stretch to the container width. */
    block?: boolean;
    accessibilityHint?: string;
    style?: StyleProp<ViewStyle>;
    testID?: string;
};

const looks: Record<
    ButtonVariant,
    { bg: keyof Palette | null; fg: keyof Palette; border?: keyof Palette }
> = {
    primary: { bg: 'primary', fg: 'onPrimary' },
    secondary: { bg: 'surface', fg: 'text', border: 'borderStrong' },
    ghost: { bg: null, fg: 'primary' },
    danger: { bg: 'danger', fg: 'onDanger' },
};

export function Button({
    label,
    onPress,
    variant = 'primary',
    size = 'md',
    icon: Icon,
    loading = false,
    disabled = false,
    block = false,
    accessibilityHint,
    style,
    testID,
}: ButtonProps) {
    const { colors, radius, spacing } = useTheme();
    const haptics = useHaptics();
    const look = looks[variant];
    const fg = colors[look.fg];
    const inactive = disabled || loading;
    return (
        <PressableScale
            testID={testID}
            role="button"
            accessibilityLabel={label}
            accessibilityHint={accessibilityHint}
            accessibilityState={{ disabled: inactive, busy: loading }}
            disabled={inactive}
            onPress={() => {
                haptics.tap();
                onPress?.();
            }}
            style={[
                styles.base,
                {
                    minHeight: size === 'lg' ? 52 : minTouchTarget,
                    paddingHorizontal: size === 'lg' ? spacing.xl : spacing.lg,
                    borderRadius: radius.lg,
                    backgroundColor: look.bg ? colors[look.bg] : 'transparent',
                    borderColor: look.border
                        ? colors[look.border]
                        : 'transparent',
                    opacity: disabled ? 0.5 : 1,
                    alignSelf: block ? 'stretch' : 'flex-start',
                },
                style,
            ]}
        >
            <View style={styles.row}>
                {loading ? (
                    <ActivityIndicator color={fg} size="small" />
                ) : Icon ? (
                    <Icon color={fg} size={18} strokeWidth={2.2} />
                ) : null}
                <Text
                    variant="bodyStrong"
                    style={{ color: fg }}
                    numberOfLines={1}
                >
                    {label}
                </Text>
            </View>
        </PressableScale>
    );
}

const styles = StyleSheet.create({
    base: {
        borderWidth: StyleSheet.hairlineWidth * 2,
        justifyContent: 'center',
        alignItems: 'center',
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
