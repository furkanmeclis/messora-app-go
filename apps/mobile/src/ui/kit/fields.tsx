import { Column, Text as NativeText, TextInput } from '@expo/ui';
import type { KeyboardTypeOptions, TextInputProps } from 'react-native';

import { useTheme } from '@/design/theme';

/**
 * A native text field row for a `FormSection` (SwiftUI `TextField` /
 * `SecureField`, Material 3 text field): a small label, the field, and an
 * inline error under it.
 *
 * The field keeps its own text natively; `value` is only its starting
 * text. To reset it from outside, remount it with a new `key`.
 */
export function FormTextField({
    label,
    value,
    onChangeText,
    placeholder,
    error,
    hint,
    multiline,
    lines,
    keyboardType,
    autoCapitalize,
    autoCorrect,
    autoComplete,
    secureTextEntry,
    autoFocus,
    editable = true,
    maxLength,
    onSubmitEditing,
    returnKeyType,
    testID,
}: {
    label: string;
    value?: string;
    onChangeText: (text: string) => void;
    placeholder?: string;
    /** Shown in red under the field (validation). */
    error?: string | null;
    /** A muted note under the field. */
    hint?: string;
    multiline?: boolean;
    /** Lines a multiline field reserves. */
    lines?: number;
    keyboardType?: KeyboardTypeOptions;
    autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
    autoCorrect?: boolean;
    autoComplete?: TextInputProps['autoComplete'];
    secureTextEntry?: boolean;
    autoFocus?: boolean;
    editable?: boolean;
    maxLength?: number;
    onSubmitEditing?: (text: string) => void;
    returnKeyType?: 'done' | 'go' | 'next' | 'search' | 'send';
    testID?: string;
}) {
    const { colors } = useTheme();
    return (
        <Column alignment="start" spacing={4}>
            <NativeText
                textStyle={{
                    fontSize: 13,
                    color: error ? colors.danger : colors.textMuted,
                }}
            >
                {label}
            </NativeText>
            <TextInput
                testID={testID}
                defaultValue={value ?? ''}
                onChangeText={onChangeText}
                placeholder={placeholder ?? label}
                accessibilityLabel={label}
                multiline={multiline}
                numberOfLines={multiline ? (lines ?? 3) : undefined}
                keyboardType={keyboardType}
                autoCapitalize={autoCapitalize}
                autoCorrect={autoCorrect}
                autoComplete={autoComplete}
                secureTextEntry={secureTextEntry}
                autoFocus={autoFocus}
                editable={editable}
                maxLength={maxLength}
                onSubmitEditing={onSubmitEditing}
                returnKeyType={returnKeyType}
                cursorColor={colors.primary}
            />
            {error ? (
                <NativeText
                    testID={testID ? `${testID}-error` : undefined}
                    textStyle={{ fontSize: 13, color: colors.danger }}
                >
                    {error}
                </NativeText>
            ) : hint ? (
                <NativeText
                    textStyle={{ fontSize: 13, color: colors.textMuted }}
                >
                    {hint}
                </NativeText>
            ) : null}
        </Column>
    );
}
