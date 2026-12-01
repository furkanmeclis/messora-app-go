import {
    Bold,
    Code,
    Eye,
    Italic,
    Link,
    List,
    ListOrdered,
    Pencil,
    Quote,
    type LucideIcon,
} from 'lucide-react-native';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { MAX_FONT_SCALE, systemType } from '@/ui/kit';

import { applyFormat, type Format, type Selection } from './markdown';
import { MarkdownView } from './markdown-view';
import { IconTap } from './parts';

const TOOLS: { format: Format; icon: LucideIcon; label: MessageKey }[] = [
    { format: 'bold', icon: Bold, label: 'support.md.bold' },
    { format: 'italic', icon: Italic, label: 'support.md.italic' },
    { format: 'bullet', icon: List, label: 'support.md.bullet' },
    { format: 'numbered', icon: ListOrdered, label: 'support.md.numbered' },
    { format: 'link', icon: Link, label: 'support.md.link' },
    { format: 'code', icon: Code, label: 'support.md.code' },
    { format: 'quote', icon: Quote, label: 'support.md.quote' },
];

/**
 * The state that lets a toolbar format a text field's selection: pass
 * `input` to the `TextInput` and call `format`.
 */
export function useMarkdownInput(value: string, onChange: (v: string) => void) {
    const [sel, setSel] = useState<Selection>({ start: 0, end: 0 });
    const [forced, setForced] = useState<Selection | undefined>();
    const ref = useRef<ComponentRef<typeof TextInput>>(null);
    const format = (f: Format) => {
        const next = applyFormat(value, sel, f);
        onChange(next.text);
        setSel(next.selection);
        setForced(next.selection);
        ref.current?.focus();
    };
    return {
        format,
        input: {
            ref,
            value,
            selection: forced,
            onChangeText: (v: string) => {
                setForced(undefined);
                onChange(v);
            },
            onSelectionChange: (e: {
                nativeEvent: { selection: Selection };
            }) => {
                setSel(e.nativeEvent.selection);
                setForced(undefined);
            },
        },
    };
}

/** The formatting buttons (bold, italic, lists, link, code, quote). */
export function MarkdownToolbar({
    onFormat,
    disabled,
    trailing,
}: {
    onFormat: (f: Format) => void;
    disabled?: boolean;
    trailing?: ReactNode;
}) {
    const t = useT();
    return (
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <ScrollView
                horizontal
                keyboardShouldPersistTaps="always"
                showsHorizontalScrollIndicator={false}
                style={{ flex: 1 }}
                accessibilityRole="toolbar"
                accessibilityLabel={t('support.md.toolbar')}
            >
                {TOOLS.map((tool) => (
                    <IconTap
                        key={tool.format}
                        testID={`md-${tool.format}`}
                        icon={tool.icon}
                        label={t(tool.label)}
                        size={18}
                        disabled={disabled}
                        onPress={() => onFormat(tool.format)}
                    />
                ))}
            </ScrollView>
            {trailing}
        </View>
    );
}

/**
 * A Markdown field for phones: the text, a toolbar that formats the
 * selection (bold, italic, lists, link, code, quote) and a preview.
 */
export function MarkdownEditor({
    label,
    value,
    onChange,
    placeholder,
    minHeight = 140,
    maxLength,
    error,
    testID,
}: {
    label: string;
    value: string;
    onChange: (v: string) => void;
    placeholder?: string;
    minHeight?: number;
    maxLength?: number;
    error?: string;
    testID?: string;
}) {
    const t = useT();
    const { colors, spacing } = useTheme();
    const [preview, setPreview] = useState(false);
    const [focused, setFocused] = useState(false);
    const md = useMarkdownInput(value, onChange);

    return (
        <View style={{ gap: 6 }}>
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.footnote,
                    { color: error ? colors.danger : colors.textMuted },
                ]}
            >
                {label}
            </Text>
            <View
                style={{
                    borderWidth: error || focused ? 1 : 0,
                    borderColor: error ? colors.danger : colors.primary,
                    borderRadius: 10,
                    backgroundColor: colors.surfaceSunken,
                    overflow: 'hidden',
                }}
            >
                <View
                    style={{
                        borderBottomWidth: 1,
                        borderBottomColor: colors.border,
                    }}
                >
                    <MarkdownToolbar
                        onFormat={md.format}
                        disabled={preview}
                        trailing={
                            <IconTap
                                testID="md-preview"
                                icon={preview ? Pencil : Eye}
                                label={
                                    preview
                                        ? t('support.md.write')
                                        : t('support.md.preview')
                                }
                                active={preview}
                                size={18}
                                onPress={() => setPreview((p) => !p)}
                            />
                        }
                    />
                </View>
                {preview ? (
                    <View style={{ padding: spacing.md, minHeight }}>
                        {value.trim() ? (
                            <MarkdownView
                                source={value}
                                testID="md-preview-body"
                            />
                        ) : (
                            <Text
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.body,
                                    { color: colors.textMuted },
                                ]}
                            >
                                {t('support.md.nothing')}
                            </Text>
                        )}
                    </View>
                ) : (
                    <TextInput
                        {...md.input}
                        testID={testID}
                        accessibilityLabel={label}
                        accessibilityHint={error}
                        onFocus={() => setFocused(true)}
                        onBlur={() => setFocused(false)}
                        placeholder={placeholder}
                        placeholderTextColor={colors.textMuted}
                        selectionColor={colors.primary}
                        cursorColor={colors.primary}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        maxLength={maxLength}
                        multiline
                        textAlignVertical="top"
                        style={[
                            systemType.body,
                            {
                                color: colors.text,
                                minHeight,
                                padding: spacing.md,
                            },
                        ]}
                    />
                )}
            </View>
            {error ? (
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.footnote, { color: colors.danger }]}
                >
                    {error}
                </Text>
            ) : null}
        </View>
    );
}
