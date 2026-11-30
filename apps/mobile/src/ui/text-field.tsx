import { useId, useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from '@/design/theme';
import { minTouchTarget } from '@/design/tokens';

import { Text } from './text';

export type TextFieldProps = TextInputProps & {
    label: string;
    hint?: string;
    error?: string | null;
};

/** Labelled text input; the label, hint and error are read with the field. */
export function TextField({
    label,
    hint,
    error,
    style,
    onFocus,
    onBlur,
    ...rest
}: TextFieldProps) {
    const { colors, radius, spacing, typography } = useTheme();
    const [focused, setFocused] = useState(false);
    const id = useId();
    const { maxScale, ...type } = typography.body;
    const border = error
        ? colors.danger
        : focused
          ? colors.focus
          : colors.borderStrong;
    return (
        <View style={{ gap: spacing.xs }}>
            <Text variant="label" nativeID={id}>
                {label}
            </Text>
            <TextInput
                accessibilityLabel={label}
                accessibilityLabelledBy={id}
                accessibilityHint={error ?? hint}
                aria-invalid={Boolean(error)}
                placeholderTextColor={colors.textMuted}
                maxFontSizeMultiplier={maxScale}
                selectionColor={colors.primary}
                {...rest}
                onFocus={(e) => {
                    setFocused(true);
                    onFocus?.(e);
                }}
                onBlur={(e) => {
                    setFocused(false);
                    onBlur?.(e);
                }}
                style={[
                    type,
                    styles.input,
                    {
                        minHeight: minTouchTarget + 4,
                        borderRadius: radius.lg,
                        borderColor: border,
                        borderWidth: focused || error ? 2 : 1,
                        paddingHorizontal: spacing.md,
                        color: colors.text,
                        backgroundColor: colors.surface,
                    },
                    style,
                ]}
            />
            {error ? (
                <Text variant="caption" color="danger" role="alert">
                    {error}
                </Text>
            ) : hint ? (
                <Text variant="caption" color="textMuted">
                    {hint}
                </Text>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    input: { paddingVertical: 10 },
});
