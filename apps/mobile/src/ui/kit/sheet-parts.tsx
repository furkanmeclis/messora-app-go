import { Check, ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import {
    ActivityIndicator,
    Platform,
    Pressable,
    Text,
    TextInput,
    View,
    type StyleProp,
    type TextInputProps,
    type ViewStyle,
} from 'react-native';

import { useTheme } from '@/design/theme';

import { MAX_FONT_SCALE, systemType } from './type';

/**
 * React Native rows, fields and buttons for the inside of a `NativeSheet`
 * (its content is React Native, and native Expo UI views or gesture-handler
 * gestures do not belong in it). They follow the platform's metrics and
 * the system font so a sheet reads like the native lists around it.
 */

/** A tappable row: icon, title, subtitle, a check (a choice) or a chevron. */
export function SheetRow({
    title,
    subtitle,
    leading,
    trailing,
    checked,
    chevron,
    destructive,
    disabled,
    onPress,
    testID,
    accessibilityLabel,
}: {
    title: string;
    subtitle?: string;
    leading?: ReactNode;
    trailing?: ReactNode;
    /** A choice row: shows a check mark when true. */
    checked?: boolean;
    chevron?: boolean;
    destructive?: boolean;
    disabled?: boolean;
    onPress?: () => void;
    testID?: string;
    /** Replaces the label read from the title and subtitle. */
    accessibilityLabel?: string;
}) {
    const { colors, spacing } = useTheme();
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={
                accessibilityLabel ??
                (subtitle ? `${title}, ${subtitle}` : title)
            }
            accessibilityState={{
                disabled: Boolean(disabled),
                selected: checked,
            }}
            disabled={disabled || !onPress}
            onPress={onPress}
            android_ripple={{ color: colors.border }}
            style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                minHeight: 48,
                paddingHorizontal: spacing.lg,
                paddingVertical: 10,
                opacity: disabled ? 0.5 : 1,
                backgroundColor:
                    pressed && Platform.OS === 'ios'
                        ? colors.surfaceSunken
                        : 'transparent',
            })}
        >
            {leading}
            <View style={{ flex: 1, gap: 2 }}>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.body,
                        {
                            color: destructive ? colors.danger : colors.text,
                        },
                    ]}
                >
                    {title}
                </Text>
                {subtitle ? (
                    <Text
                        numberOfLines={2}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted },
                        ]}
                    >
                        {subtitle}
                    </Text>
                ) : null}
            </View>
            {trailing}
            {checked ? <Check color={colors.primary} size={20} /> : null}
            {chevron ? (
                <ChevronRight color={colors.textMuted} size={18} />
            ) : null}
        </Pressable>
    );
}

/** A labelled text field with an inline error, drawn in React Native. */
export function SheetField({
    label,
    error,
    hint,
    style,
    ...input
}: Omit<TextInputProps, 'style'> & {
    label: string;
    error?: string | null;
    hint?: string;
    style?: StyleProp<ViewStyle>;
}) {
    const { colors, spacing } = useTheme();
    return (
        <View style={[{ gap: 6 }, style]}>
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.footnote,
                    { color: error ? colors.danger : colors.textMuted },
                ]}
            >
                {label}
            </Text>
            <TextInput
                accessibilityLabel={label}
                placeholderTextColor={colors.textMuted}
                selectionColor={colors.primary}
                cursorColor={colors.primary}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                {...input}
                style={[
                    systemType.body,
                    {
                        color: colors.text,
                        backgroundColor: colors.surfaceSunken,
                        borderRadius: 10,
                        borderWidth: error ? 1 : 0,
                        borderColor: colors.danger,
                        paddingHorizontal: spacing.md,
                        paddingVertical: 10,
                        minHeight: input.multiline ? 88 : 44,
                        textAlignVertical: input.multiline ? 'top' : 'center',
                    },
                ]}
            />
            {error || hint ? (
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.footnote,
                        { color: error ? colors.danger : colors.textMuted },
                    ]}
                >
                    {error || hint}
                </Text>
            ) : null}
        </View>
    );
}

/**
 * A full-width button for a sheet's main action, in React Native: filled
 * in the brand colour, or `plain` (tinted text). `loading` shows a spinner.
 */
export function SheetButton({
    label,
    onPress,
    plain,
    destructive,
    disabled,
    loading,
    testID,
    style,
}: {
    label: string;
    onPress: () => void;
    plain?: boolean;
    destructive?: boolean;
    disabled?: boolean;
    loading?: boolean;
    testID?: string;
    style?: StyleProp<ViewStyle>;
}) {
    const { colors } = useTheme();
    const tint = destructive ? colors.danger : colors.primary;
    const on = destructive ? colors.onDanger : colors.onPrimary;
    const off = disabled || loading;
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled: Boolean(off), busy: loading }}
            disabled={off}
            onPress={onPress}
            style={({ pressed }) => [
                {
                    minHeight: 50,
                    borderRadius: Platform.OS === 'ios' ? 12 : 25,
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingHorizontal: 16,
                    backgroundColor: plain ? 'transparent' : tint,
                    opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
                },
                style,
            ]}
        >
            {loading ? (
                <ActivityIndicator color={plain ? tint : on} />
            ) : (
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.bodyStrong,
                        { color: plain ? tint : on },
                    ]}
                >
                    {label}
                </Text>
            )}
        </Pressable>
    );
}
