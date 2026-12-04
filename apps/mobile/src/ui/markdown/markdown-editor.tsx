import {
    Bold,
    Code,
    Eye,
    Heading,
    Italic,
    Link,
    List,
    ListOrdered,
    Maximize2,
    Pencil,
    Quote,
    type LucideIcon,
} from 'lucide-react-native';
import {
    useImperativeHandle,
    useRef,
    useState,
    type ComponentRef,
    type ReactNode,
    type Ref,
} from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';

import type { FieldHandle } from '../kit/form-errors';
import { IconTap } from '../kit/icon-tap';
import { useReveal } from '../kit/reveal';
import { NativeSheet } from '../kit/sheet';
import { fieldBox, FieldFrame } from '../kit/text-field';
import { MAX_FONT_SCALE, systemType } from '../kit/type';

import {
    applyFormat,
    continueList,
    type Format,
    type Selection,
} from './markdown';
import { MarkdownView } from './markdown-view';

const TOOLS: { format: Format; icon: LucideIcon; label: MessageKey }[] = [
    { format: 'heading', icon: Heading, label: 'ui.md.heading' },
    { format: 'bold', icon: Bold, label: 'ui.md.bold' },
    { format: 'italic', icon: Italic, label: 'ui.md.italic' },
    { format: 'bullet', icon: List, label: 'ui.md.bullet' },
    { format: 'numbered', icon: ListOrdered, label: 'ui.md.numbered' },
    { format: 'link', icon: Link, label: 'ui.md.link' },
    { format: 'code', icon: Code, label: 'ui.md.code' },
    { format: 'quote', icon: Quote, label: 'ui.md.quote' },
];

/**
 * The state that lets a toolbar format a text field's selection: pass
 * `input` to the `TextInput` and call `format`. Enter in a list starts the
 * next item.
 */
export function useMarkdownInput(value: string, onChange: (v: string) => void) {
    const [sel, setSel] = useState<Selection>({ start: 0, end: 0 });
    const [forced, setForced] = useState<Selection | undefined>();
    const ref = useRef<ComponentRef<typeof TextInput>>(null);
    const apply = (next: { text: string; selection: Selection }) => {
        onChange(next.text);
        setSel(next.selection);
        setForced(next.selection);
    };
    const format = (f: Format) => {
        apply(applyFormat(value, sel, f));
        ref.current?.focus();
    };
    return {
        format,
        focus: () => ref.current?.focus(),
        input: {
            ref,
            value,
            selection: forced,
            onChangeText: (v: string) => {
                const next = continueList(value, v);
                if (next) return apply(next);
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

/** The formatting buttons (heading, bold, italic, lists, link, code, quote). */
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
                accessibilityLabel={t('ui.md.toolbar')}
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

type EditorProps = {
    label: string;
    value: string;
    onChange: (v: string) => void;
    /** An example of what to write; not the label again. */
    placeholder?: string;
    maxLength?: number;
    testID?: string;
};

/** The whole-screen editor: the text, the toolbar over the keyboard. */
export function MarkdownSheet({
    label,
    value,
    onDone,
    onClose,
    placeholder,
    maxLength,
    testID,
}: Omit<EditorProps, 'onChange'> & {
    onDone: (v: string) => void;
    onClose: () => void;
}) {
    const t = useT();
    const { colors, spacing } = useTheme();
    const [text, setText] = useState(value);
    const [preview, setPreview] = useState(false);
    const md = useMarkdownInput(text, setText);
    return (
        <NativeSheet
            visible
            // Closing keeps the text, as a text field does.
            onClose={() => {
                onDone(text);
                onClose();
            }}
            size="full"
            title={label}
            scroll={false}
            action={{
                testID: 'md-done',
                label: t('common.done'),
                onPress: () => {
                    onDone(text);
                    onClose();
                },
            }}
            footer={
                <MarkdownToolbar
                    onFormat={md.format}
                    disabled={preview}
                    trailing={
                        <PreviewTap
                            on={preview}
                            onPress={() => setPreview((p) => !p)}
                        />
                    }
                />
            }
        >
            <View
                style={[fieldBox(colors, {}), { flex: 1, overflow: 'hidden' }]}
            >
                {preview ? (
                    <ScrollView contentContainerStyle={{ padding: spacing.md }}>
                        <Rendered value={text} />
                    </ScrollView>
                ) : (
                    <TextInput
                        {...md.input}
                        testID={testID}
                        accessibilityLabel={label}
                        autoFocus
                        placeholder={placeholder}
                        placeholderTextColor={colors.placeholder}
                        selectionColor={colors.primary}
                        cursorColor={colors.primary}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        maxLength={maxLength}
                        multiline
                        textAlignVertical="top"
                        style={[
                            systemType.body,
                            {
                                flex: 1,
                                color: colors.text,
                                padding: spacing.md,
                            },
                        ]}
                    />
                )}
            </View>
        </NativeSheet>
    );
}

function PreviewTap({ on, onPress }: { on: boolean; onPress: () => void }) {
    const t = useT();
    return (
        <IconTap
            testID="md-preview"
            icon={on ? Pencil : Eye}
            label={on ? t('ui.md.write') : t('ui.md.preview')}
            active={on}
            size={18}
            onPress={onPress}
        />
    );
}

function Rendered({ value }: { value: string }) {
    const t = useT();
    const { colors } = useTheme();
    return value.trim() ? (
        <MarkdownView source={value} testID="md-preview-body" />
    ) : (
        <Text
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[systemType.body, { color: colors.textMuted }]}
        >
            {t('ui.md.nothing')}
        </Text>
    );
}

/**
 * A Markdown field for React Native content (a ticket, a sheet): a toolbar
 * that formats the selection, the text, a preview, and a button that opens
 * the same text in a full-height editor. In a native `Form` use
 * `FormMarkdownField`.
 */
export function MarkdownEditor({
    label,
    optional,
    value,
    onChange,
    onEdited,
    placeholder,
    minHeight = 140,
    maxLength,
    error,
    hint,
    ref,
    testID,
}: EditorProps & {
    optional?: boolean;
    minHeight?: number;
    error?: string | null;
    hint?: string;
    onEdited?: () => void;
    ref?: Ref<FieldHandle>;
}) {
    const t = useT();
    const { colors, spacing } = useTheme();
    const [preview, setPreview] = useState(false);
    const [focused, setFocused] = useState(false);
    const [full, setFull] = useState(false);
    const box = useRef<ComponentRef<typeof View>>(null);
    const reveal = useReveal();
    const change = (v: string) => {
        onEdited?.();
        onChange(v);
    };
    const md = useMarkdownInput(value, change);
    const { focus } = md;
    useImperativeHandle(ref, () => ({
        focus: () => {
            setPreview(false);
            reveal?.(box);
            focus();
        },
    }));
    return (
        <View ref={box} collapsable={false}>
            <FieldFrame
                label={label}
                optional={optional}
                error={error}
                hint={hint}
                errorTestID={testID ? `${testID}-error` : undefined}
            >
                <View
                    style={[
                        fieldBox(colors, { focused, error: Boolean(error) }),
                        { overflow: 'hidden' },
                    ]}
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
                                <>
                                    <PreviewTap
                                        on={preview}
                                        onPress={() => setPreview((p) => !p)}
                                    />
                                    <IconTap
                                        testID="md-full"
                                        icon={Maximize2}
                                        label={t('ui.md.open')}
                                        size={18}
                                        onPress={() => setFull(true)}
                                    />
                                </>
                            }
                        />
                    </View>
                    {preview ? (
                        <View style={{ padding: spacing.md, minHeight }}>
                            <Rendered value={value} />
                        </View>
                    ) : (
                        <TextInput
                            {...md.input}
                            testID={testID}
                            accessibilityLabel={label}
                            accessibilityHint={error ?? hint}
                            onFocus={() => setFocused(true)}
                            onBlur={() => setFocused(false)}
                            placeholder={placeholder}
                            placeholderTextColor={colors.placeholder}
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
            </FieldFrame>
            {full ? (
                <MarkdownSheet
                    label={label}
                    value={value}
                    onDone={(v) => {
                        if (v !== value) change(v);
                    }}
                    onClose={() => setFull(false)}
                    placeholder={placeholder}
                    maxLength={maxLength}
                    testID={testID ? `${testID}-full` : undefined}
                />
            ) : null}
        </View>
    );
}
