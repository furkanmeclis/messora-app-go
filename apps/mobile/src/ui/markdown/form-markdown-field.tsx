import { RNHostView } from '@expo/ui';
import { Pencil } from 'lucide-react-native';
import { useImperativeHandle, useState, type Ref } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';

import type { FieldHandle } from '../kit/form-errors';
import { fieldBox, FieldFrame } from '../kit/text-field';
import { MAX_FONT_SCALE, systemType } from '../kit/type';

import { MarkdownSheet } from './markdown-editor';
import { MarkdownView } from './markdown-view';

/** How much of a long text the row shows before it is cut. */
const SHOWN = 220;

/**
 * Markdown as a row of a native `FormSection` (an agent's instructions):
 * the text as it will read, cut when it is long; a tap opens the editor
 * over the whole screen, with the toolbar and a preview.
 */
export function FormMarkdownField({
    label,
    optional,
    value,
    onChange,
    onEdited,
    placeholder,
    maxLength,
    error,
    hint,
    ref,
    testID,
}: {
    label: string;
    optional?: boolean;
    value: string;
    onChange: (v: string) => void;
    onEdited?: () => void;
    /** An example of what to write; not the label again. */
    placeholder?: string;
    maxLength?: number;
    error?: string | null;
    hint?: string;
    ref?: Ref<FieldHandle>;
    testID?: string;
}) {
    const t = useT();
    const { colors, spacing } = useTheme();
    const [open, setOpen] = useState(false);
    const [height, setHeight] = useState(0);
    useImperativeHandle(ref, () => ({ focus: () => setOpen(true) }), []);
    return (
        <RNHostView matchContents={{ vertical: true }}>
            <View style={{ paddingVertical: 4 }}>
                <FieldFrame
                    label={label}
                    optional={optional}
                    error={error}
                    hint={hint}
                    counter={
                        maxLength ? `${value.length} / ${maxLength}` : undefined
                    }
                    errorTestID={testID ? `${testID}-error` : undefined}
                >
                    <Pressable
                        testID={testID}
                        role="button"
                        accessibilityLabel={`${label}. ${t('ui.md.open')}`}
                        accessibilityHint={error ?? undefined}
                        onPress={() => setOpen(true)}
                        style={[
                            fieldBox(colors, {
                                focused: open,
                                error: Boolean(error),
                            }),
                            { overflow: 'hidden' },
                        ]}
                    >
                        <View
                            pointerEvents="none"
                            style={{
                                minHeight: 72,
                                maxHeight: SHOWN,
                                overflow: 'hidden',
                            }}
                        >
                            <View
                                onLayout={(e) =>
                                    setHeight(e.nativeEvent.layout.height)
                                }
                                style={{ padding: spacing.md }}
                            >
                                {value.trim() ? (
                                    <MarkdownView source={value} />
                                ) : (
                                    <Text
                                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                                        style={[
                                            systemType.body,
                                            { color: colors.placeholder },
                                        ]}
                                    >
                                        {placeholder ?? t('ui.md.empty')}
                                    </Text>
                                )}
                            </View>
                        </View>
                        <View
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: spacing.sm,
                                minHeight: 44,
                                borderTopWidth: height > SHOWN ? 1 : 0,
                                borderTopColor: colors.border,
                            }}
                        >
                            <Pencil size={16} color={colors.primary} />
                            <Text
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.subhead,
                                    {
                                        color: colors.primary,
                                        fontWeight: '600',
                                    },
                                ]}
                            >
                                {t('ui.md.write')}
                            </Text>
                        </View>
                    </Pressable>
                </FieldFrame>
                {open ? (
                    <MarkdownSheet
                        label={label}
                        value={value}
                        onDone={(v) => {
                            if (v === value) return;
                            onEdited?.();
                            onChange(v);
                        }}
                        onClose={() => setOpen(false)}
                        placeholder={placeholder}
                        maxLength={maxLength}
                        testID={testID ? `${testID}-editor` : undefined}
                    />
                ) : null}
            </View>
        </RNHostView>
    );
}
