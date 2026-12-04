import { forwardRef, useState, type ReactNode } from 'react';
import {
    ActivityIndicator,
    Pressable,
    Text,
    TextInput,
    View,
    type TextInputInstance,
    type TextInputProps,
} from 'react-native';

import { useHaptics } from '@/design/haptics';
import { useTheme } from '@/design/theme';
import { MAX_FONT_SCALE, systemType } from '@/ui/kit';

/**
 * Building blocks of the sign-in screens. They are drawn here rather than
 * with the native form kit: a sign-in screen is a single focused task with a
 * large call to action, which a grouped settings list doesn't express well.
 */

export const AUTH_HEIGHT = 52;

/** A large, full-width button: the screen's main action or an alternative. */
export function AuthButton({
    label,
    onPress,
    variant = 'primary',
    icon,
    loading,
    disabled,
    testID,
}: {
    label: string;
    onPress: () => void;
    variant?: 'primary' | 'secondary';
    icon?: ReactNode;
    loading?: boolean;
    disabled?: boolean;
    testID?: string;
}) {
    const { colors, radius } = useTheme();
    const haptics = useHaptics();
    const primary = variant === 'primary';
    const inactive = disabled || loading;
    return (
        <Pressable
            testID={testID}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{
                disabled: Boolean(inactive),
                busy: Boolean(loading),
            }}
            disabled={inactive}
            onPress={() => {
                haptics.tap();
                onPress();
            }}
            style={({ pressed }) => ({
                height: AUTH_HEIGHT,
                borderRadius: radius.lg + 2,
                alignItems: 'center',
                justifyContent: 'center',
                flexDirection: 'row',
                gap: 10,
                backgroundColor: primary ? colors.primary : colors.surface,
                borderWidth: primary ? 0 : 1,
                borderColor: colors.borderStrong,
                opacity: disabled && !loading ? 0.45 : pressed ? 0.85 : 1,
                transform: [{ scale: pressed ? 0.985 : 1 }],
            })}
        >
            {loading ? (
                <ActivityIndicator
                    color={primary ? colors.onPrimary : colors.primary}
                />
            ) : (
                <>
                    {icon}
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.headline,
                            { color: primary ? colors.onPrimary : colors.text },
                        ]}
                    >
                        {label}
                    </Text>
                </>
            )}
        </Pressable>
    );
}

/** A labelled text field with an optional icon, trailing control and error. */
export const AuthField = forwardRef<
    TextInputInstance,
    TextInputProps & {
        label: string;
        icon?: ReactNode;
        trailing?: ReactNode;
        error?: string | null;
    }
>(function AuthField({ label, icon, trailing, error, style, ...input }, ref) {
    const { colors, radius, spacing } = useTheme();
    const [focused, setFocused] = useState(false);
    return (
        <View style={{ gap: 6 }}>
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.footnote,
                    { color: colors.textMuted, fontWeight: '600' },
                ]}
            >
                {label}
            </Text>
            <View
                style={{
                    height: AUTH_HEIGHT,
                    borderRadius: radius.lg + 2,
                    borderWidth: focused || error ? 1.5 : 1,
                    borderColor: error
                        ? colors.danger
                        : focused
                          ? colors.primary
                          : colors.border,
                    backgroundColor: colors.surface,
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingHorizontal: spacing.md + 2,
                    gap: spacing.sm + 2,
                }}
            >
                {icon}
                <TextInput
                    ref={ref}
                    accessibilityLabel={label}
                    placeholderTextColor={colors.textMuted}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    {...input}
                    onFocus={(e) => {
                        setFocused(true);
                        input.onFocus?.(e);
                    }}
                    onBlur={(e) => {
                        setFocused(false);
                        input.onBlur?.(e);
                    }}
                    style={[
                        systemType.body,
                        { flex: 1, height: '100%', color: colors.text },
                        style,
                    ]}
                />
                {trailing}
            </View>
            {error ? (
                <Text
                    testID={input.testID ? `${input.testID}-error` : undefined}
                    accessibilityRole="alert"
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.footnote, { color: colors.danger }]}
                >
                    {error}
                </Text>
            ) : null}
        </View>
    );
});

/** A thin rule with a word in the middle ("or"). */
export function AuthDivider({ label }: { label: string }) {
    const { colors } = useTheme();
    const line = { flex: 1, height: 1, backgroundColor: colors.border };
    return (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={line} />
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[systemType.footnote, { color: colors.textMuted }]}
            >
                {label}
            </Text>
            <View style={line} />
        </View>
    );
}

/** A text link in the brand colour. */
export function AuthLink({
    label,
    onPress,
    testID,
    align = 'center',
}: {
    label: string;
    onPress: () => void;
    testID?: string;
    align?: 'center' | 'flex-end' | 'flex-start';
}) {
    const { colors } = useTheme();
    return (
        <Pressable
            testID={testID}
            accessibilityRole="link"
            hitSlop={10}
            onPress={onPress}
            style={({ pressed }) => ({
                alignSelf: align,
                opacity: pressed ? 0.6 : 1,
            })}
        >
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.subhead,
                    { color: colors.primary, fontWeight: '600' },
                ]}
            >
                {label}
            </Text>
        </Pressable>
    );
}
