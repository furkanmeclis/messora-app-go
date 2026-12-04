import { CircleAlert, type LucideIcon } from 'lucide-react-native';
import {
    useImperativeHandle,
    useRef,
    useState,
    type ComponentRef,
    type ReactNode,
    type Ref,
} from 'react';
import {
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
import type { Palette } from '@/design/tokens';
import { useT } from '@/i18n/i18n';

import type { FieldHandle } from './form-errors';
import { useReveal } from './reveal';
import { MAX_FONT_SCALE, systemType } from './type';

/** Corner radius of every field in the app. */
export const FIELD_RADIUS = Platform.OS === 'ios' ? 12 : 10;

/**
 * A field's outline: grey at rest, the accent while it has focus, red when
 * it is wrong (with a red tint, so it does not depend on colour vision
 * alone together with the message's icon). The padding makes up for the
 * thicker line, so nothing moves.
 */
export function fieldBox(
    colors: Palette,
    {
        focused,
        error,
        disabled,
    }: { focused?: boolean; error?: boolean; disabled?: boolean },
): ViewStyle {
    const strong = focused || error;
    return {
        borderRadius: FIELD_RADIUS,
        borderWidth: strong ? 2 : 1,
        margin: strong ? 0 : 1,
        borderColor: error
            ? colors.danger
            : focused
              ? colors.primary
              : colors.fieldBorder,
        backgroundColor: error ? colors.dangerSoft : colors.field,
        opacity: disabled ? 0.6 : 1,
    };
}

/**
 * The frame every React Native field shares: the label in the text colour
 * above, the control, and under it the error (icon and red text) or a hint.
 * Use it for controls of your own (a picker, a group of choices).
 */
export function FieldFrame({
    label,
    optional,
    error,
    hint,
    counter,
    children,
    ref,
    style,
    errorTestID,
}: {
    label?: string;
    /** Adds "Optional" after the label. */
    optional?: boolean;
    error?: string | null;
    hint?: string;
    /** "12 / 120" at the end of the label's line. */
    counter?: string;
    children: ReactNode;
    /**
     * Part of what `useFormErrors().field(…)` gives, so it can be spread
     * here; the control clears its error itself (`errors.clear(key)`).
     */
    onEdited?: () => void;
    /** For `useFormErrors`: brings the control into view. */
    ref?: Ref<FieldHandle>;
    style?: StyleProp<ViewStyle>;
    errorTestID?: string;
}) {
    const { colors } = useTheme();
    const t = useT();
    const box = useRef<ComponentRef<typeof View>>(null);
    const reveal = useReveal();
    useImperativeHandle(ref, () => ({ focus: () => reveal?.(box) }), [reveal]);
    return (
        <View ref={box} collapsable={false} style={[{ gap: 6 }, style]}>
            {label ? (
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'baseline',
                        gap: 6,
                    }}
                >
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            {
                                color: error ? colors.danger : colors.text,
                                fontWeight: '600',
                                flexShrink: 1,
                            },
                        ]}
                    >
                        {label}
                    </Text>
                    {optional ? (
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.footnote,
                                { color: colors.textMuted },
                            ]}
                        >
                            {t('common.optional')}
                        </Text>
                    ) : null}
                    {counter ? (
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.footnote,
                                {
                                    color: colors.textMuted,
                                    marginLeft: 'auto',
                                    fontVariant: ['tabular-nums'],
                                },
                            ]}
                        >
                            {counter}
                        </Text>
                    ) : null}
                </View>
            ) : null}
            {children}
            {error ? (
                <FieldError testID={errorTestID}>{error}</FieldError>
            ) : hint ? (
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.footnote, { color: colors.textMuted }]}
                >
                    {hint}
                </Text>
            ) : null}
        </View>
    );
}

/** The line under a wrong field. */
export function FieldError({
    children,
    testID,
}: {
    children: string;
    testID?: string;
}) {
    const { colors } = useTheme();
    return (
        <View
            accessible
            role="alert"
            accessibilityLabel={children}
            style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}
        >
            <View style={{ paddingTop: 1 }}>
                <CircleAlert
                    color={colors.danger}
                    size={16}
                    strokeWidth={2.5}
                />
            </View>
            <Text
                testID={testID}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.footnote,
                    { color: colors.danger, fontWeight: '600', flex: 1 },
                ]}
            >
                {children}
            </Text>
        </View>
    );
}

export type TextFieldProps = Omit<TextInputProps, 'style'> & {
    label: string;
    /** Adds "Optional" after the label; do not write it as a placeholder. */
    optional?: boolean;
    error?: string | null;
    hint?: string;
    /** An icon at the start of the field (search, phone, e-mail). */
    icon?: LucideIcon;
    /** A control at the end of the field (clear, show password). */
    trailing?: ReactNode;
    /** Shows how many characters of `maxLength` are used. */
    counter?: boolean;
    /** Called with every change; `useFormErrors` clears the error with it. */
    onEdited?: () => void;
    ref?: Ref<FieldHandle>;
    style?: StyleProp<ViewStyle>;
};

/**
 * A text field for React Native content: sheets, `ScrollBody`, dialogs (in
 * a native `Form` use `FormTextField`, which looks the same). The label is
 * always visible above; a placeholder is only an example of what to type
 * and is dropped when it repeats the label.
 */
export function TextField({
    label,
    optional,
    error,
    hint,
    icon: Icon,
    trailing,
    counter,
    onEdited,
    ref,
    style,
    ...input
}: TextFieldProps) {
    const { colors, spacing } = useTheme();
    const [focused, setFocused] = useState(false);
    const box = useRef<ComponentRef<typeof View>>(null);
    const field = useRef<ComponentRef<typeof TextInput>>(null);
    const reveal = useReveal();
    useImperativeHandle(
        ref,
        () => ({
            focus: () => {
                reveal?.(box);
                field.current?.focus();
            },
        }),
        [reveal],
    );
    const disabled = input.editable === false;
    return (
        <View ref={box} collapsable={false} style={style}>
            <FieldFrame
                label={label}
                optional={optional}
                error={error}
                hint={hint}
                counter={
                    counter && input.maxLength
                        ? `${(input.value ?? '').length} / ${input.maxLength}`
                        : undefined
                }
                errorTestID={input.testID ? `${input.testID}-error` : undefined}
            >
                <Pressable
                    accessible={false}
                    disabled={disabled}
                    onPress={() => field.current?.focus()}
                    style={[
                        fieldBox(colors, {
                            focused,
                            error: Boolean(error),
                            disabled,
                        }),
                        {
                            flexDirection: 'row',
                            alignItems: input.multiline
                                ? 'flex-start'
                                : 'center',
                            paddingHorizontal: spacing.md,
                            gap: spacing.sm,
                        },
                    ]}
                >
                    {Icon ? (
                        <View style={{ paddingTop: input.multiline ? 13 : 0 }}>
                            <Icon
                                color={
                                    error
                                        ? colors.danger
                                        : focused
                                          ? colors.primary
                                          : colors.textMuted
                                }
                                size={18}
                            />
                        </View>
                    ) : null}
                    <TextInput
                        ref={field}
                        accessibilityLabel={label}
                        accessibilityHint={error ?? hint}
                        aria-invalid={Boolean(error)}
                        placeholderTextColor={colors.placeholder}
                        selectionColor={colors.primary}
                        cursorColor={colors.primary}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        {...input}
                        placeholder={
                            input.placeholder === label
                                ? undefined
                                : input.placeholder
                        }
                        onChangeText={(v) => {
                            onEdited?.();
                            input.onChangeText?.(v);
                        }}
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
                            {
                                // An exact line height clips the text of a
                                // single line field on iOS.
                                lineHeight: input.multiline
                                    ? systemType.body.lineHeight
                                    : undefined,
                                flex: 1,
                                color: colors.text,
                                paddingHorizontal: 0,
                                paddingVertical: 11,
                                minHeight: input.multiline ? 96 : 46,
                                textAlignVertical: input.multiline
                                    ? 'top'
                                    : 'center',
                            },
                        ]}
                    />
                    {trailing}
                </Pressable>
            </FieldFrame>
        </View>
    );
}
