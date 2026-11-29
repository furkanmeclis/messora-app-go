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
import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, TextInput, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { IconButton, Text } from '@/ui';

import { applyFormat, type Format, type Selection } from './markdown';
import { MarkdownView } from './markdown-view';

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
    const { colors, spacing, radius, typography } = useTheme();
    const [sel, setSel] = useState<Selection>({ start: 0, end: 0 });
    const [preview, setPreview] = useState(false);
    const [focused, setFocused] = useState(false);
    const [forced, setForced] = useState<Selection | undefined>();
    const input = useRef<ComponentRef<typeof TextInput>>(null);
    const { maxScale, ...type } = typography.body;

    const format = (f: Format) => {
        const next = applyFormat(value, sel, f);
        onChange(next.text);
        setSel(next.selection);
        setForced(next.selection);
        input.current?.focus();
    };

    return (
        <View style={{ gap: spacing.xs }}>
            <Text variant="label">{label}</Text>
            <View
                style={{
                    borderWidth: 1,
                    borderColor: error
                        ? colors.danger
                        : focused
                          ? colors.focus
                          : colors.borderStrong,
                    borderRadius: radius.lg,
                    backgroundColor: colors.surface,
                    overflow: 'hidden',
                }}
            >
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        borderBottomWidth: 1,
                        borderBottomColor: colors.border,
                        backgroundColor: colors.surfaceSunken,
                    }}
                >
                    <ScrollView
                        horizontal
                        keyboardShouldPersistTaps="always"
                        showsHorizontalScrollIndicator={false}
                        style={{ flex: 1 }}
                        accessibilityRole="toolbar"
                        accessibilityLabel={t('support.md.toolbar')}
                    >
                        {TOOLS.map((tool) => (
                            <IconButton
                                key={tool.format}
                                testID={`md-${tool.format}`}
                                icon={tool.icon}
                                label={t(tool.label)}
                                size={18}
                                disabled={preview}
                                onPress={() => format(tool.format)}
                            />
                        ))}
                    </ScrollView>
                    <IconButton
                        testID="md-preview"
                        icon={preview ? Pencil : Eye}
                        label={
                            preview
                                ? t('support.md.write')
                                : t('support.md.preview')
                        }
                        tone={preview ? 'primary' : 'text'}
                        size={18}
                        onPress={() => setPreview((p) => !p)}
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
                            <Text color="textMuted">
                                {t('support.md.nothing')}
                            </Text>
                        )}
                    </View>
                ) : (
                    <TextInput
                        ref={input}
                        testID={testID}
                        accessibilityLabel={label}
                        accessibilityHint={error}
                        value={value}
                        onChangeText={(v) => {
                            setForced(undefined);
                            onChange(v);
                        }}
                        selection={forced}
                        onSelectionChange={(e) => {
                            setSel(e.nativeEvent.selection);
                            setForced(undefined);
                        }}
                        onFocus={() => setFocused(true)}
                        onBlur={() => setFocused(false)}
                        placeholder={placeholder}
                        placeholderTextColor={colors.textMuted}
                        selectionColor={colors.primary}
                        maxFontSizeMultiplier={maxScale}
                        maxLength={maxLength}
                        multiline
                        textAlignVertical="top"
                        style={[
                            type,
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
                <Text variant="caption" color="danger">
                    {error}
                </Text>
            ) : null}
        </View>
    );
}
