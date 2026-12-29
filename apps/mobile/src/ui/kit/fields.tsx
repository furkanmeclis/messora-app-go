import {
    Column,
    Row,
    RNHostView,
    Text as NativeText,
    TextInput,
    type TextInputRef,
} from '@expo/ui';
import {
    background,
    frame,
    padding,
    shapes,
} from '@expo/ui/swift-ui/modifiers';
import { CircleAlert } from 'lucide-react-native';
import {
    useImperativeHandle,
    useLayoutEffect,
    useRef,
    useState,
    type Ref,
} from 'react';
import {
    Platform,
    View,
    type KeyboardTypeOptions,
    type TextInputProps,
} from 'react-native';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';

import type { FieldHandle } from './form-errors';
import { closeKeyboard } from './keyboard';
import { FIELD_RADIUS } from './text-field';

/** The line under a native field: an icon with the error, or a hint. */
function FieldNote({
    error,
    hint,
    testID,
}: {
    error?: string | null;
    hint?: string;
    testID?: string;
}) {
    const { colors } = useTheme();
    if (error)
        return (
            <Row alignment="center" spacing={6}>
                <RNHostView matchContents>
                    <View>
                        <CircleAlert
                            color={colors.danger}
                            size={16}
                            strokeWidth={2.5}
                        />
                    </View>
                </RNHostView>
                <NativeText
                    testID={testID ? `${testID}-error` : undefined}
                    textStyle={{
                        fontSize: 13,
                        fontWeight: '600',
                        color: colors.danger,
                    }}
                >
                    {error}
                </NativeText>
            </Row>
        );
    if (hint)
        return (
            <NativeText textStyle={{ fontSize: 13, color: colors.textMuted }}>
                {hint}
            </NativeText>
        );
    return null;
}

/**
 * A rounded outline in SwiftUI: the fill in a rounded rectangle, then the
 * line's colour in a larger one behind it. (`border` draws a square that a
 * clip would cut off at the corners.) The outer padding makes up for the
 * thicker line, so nothing moves with focus.
 *
 * The frame makes the box as wide as the row. A `width: '100%'` style does the
 * opposite there: Expo UI resolves a percentage only inside its own stacks, and
 * in a row of a SwiftUI `Form` the field shrinks to its text.
 */
function ring(fill: string, edge: string, line: number) {
    const shape = (cornerRadius: number) =>
        shapes.roundedRectangle({
            cornerRadius,
            roundedCornerStyle: 'continuous',
        });
    return [
        frame({ maxWidth: Infinity, alignment: 'leading' }),
        padding({ horizontal: 12, vertical: 11 }),
        background(fill, shape(FIELD_RADIUS - line)),
        padding({ all: line }),
        background(edge, shape(FIELD_RADIUS)),
        padding({ all: 2 - line }),
    ];
}

/**
 * A native text field row for a `FormSection` (SwiftUI `TextField` /
 * `SecureField`, a Compose text field), drawn like `TextField`: the label
 * above, an outlined box that turns to the accent with focus and red when
 * it is wrong, then the error or a hint. The placeholder is an example of
 * what to type; one that repeats the label is dropped.
 *
 * The field keeps its own text natively; `value` is only its starting
 * text. To reset it from outside, remount it with a new `key`.
 */
export function FormTextField({
    label,
    optional,
    value,
    onChangeText,
    onEdited,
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
    ref,
    testID,
}: {
    label: string;
    /** Adds "Optional" after the label. */
    optional?: boolean;
    value?: string;
    onChangeText: (text: string) => void;
    /** Called with every change; `useFormErrors` clears the error with it. */
    onEdited?: () => void;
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
    ref?: Ref<FieldHandle>;
    testID?: string;
}) {
    const { colors } = useTheme();
    const t = useT();
    const [focused, setFocused] = useState(false);
    const input = useRef<TextInputRef>(null);
    useImperativeHandle(
        ref,
        () => ({
            focus: () => {
                try {
                    void input.current?.focus();
                } catch {
                    // The native view is not there (yet): the message at the
                    // field says enough.
                }
            },
        }),
        [],
    );
    // A row that goes away with the keyboard still open ends the app on iOS:
    // UIKit throws when the list drops the row of the active field.
    const active = useRef(false);
    useLayoutEffect(
        () => () => {
            if (active.current) void closeKeyboard();
        },
        [],
    );
    const line = focused || error ? 2 : 1;
    const edge = error
        ? colors.danger
        : focused
          ? colors.primary
          : colors.fieldBorder;
    const fill = error ? colors.dangerSoft : colors.field;
    return (
        <Column
            alignment="start"
            spacing={6}
            style={{ width: '100%', paddingVertical: 4 }}
        >
            <Row alignment="center" spacing={6}>
                <NativeText
                    textStyle={{
                        fontSize: Platform.OS === 'ios' ? 15 : 14,
                        fontWeight: '600',
                        color: error ? colors.danger : colors.text,
                    }}
                >
                    {label}
                </NativeText>
                {optional ? (
                    <NativeText
                        textStyle={{ fontSize: 13, color: colors.textMuted }}
                    >
                        {t('common.optional')}
                    </NativeText>
                ) : null}
            </Row>
            <TextInput
                ref={input}
                testID={testID}
                defaultValue={value ?? ''}
                onChangeText={(v) => {
                    onEdited?.();
                    onChangeText(v);
                }}
                onFocus={() => {
                    active.current = true;
                    setFocused(true);
                }}
                onBlur={() => {
                    active.current = false;
                    setFocused(false);
                }}
                placeholder={placeholder === label ? undefined : placeholder}
                placeholderTextColor={colors.placeholder}
                accessibilityLabel={error ? `${label}. ${error}` : label}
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
                textStyle={{
                    fontSize: Platform.OS === 'ios' ? 17 : 16,
                    color: colors.text,
                }}
                style={{
                    opacity: editable ? 1 : 0.6,
                    ...(Platform.OS === 'ios'
                        ? null
                        : {
                              width: '100%',
                              paddingHorizontal: 12,
                              paddingVertical: 12,
                              borderRadius: FIELD_RADIUS,
                              borderWidth: line,
                              borderColor: edge,
                              backgroundColor: fill,
                          }),
                }}
                modifiers={
                    Platform.OS === 'ios' ? ring(fill, edge, line) : undefined
                }
            />
            <FieldNote error={error} hint={hint} testID={testID} />
        </Column>
    );
}
