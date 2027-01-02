import {
    ArrowUp,
    Paperclip,
    Square,
    type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/design/theme';
import { touchSlop } from '@/design/tokens';
import type { FileSource } from '@/features/library/pick-file';
import { useT } from '@/i18n/i18n';
import { ActionMenu, MAX_FONT_SCALE, systemType } from '@/ui/kit';

import { GivenFiles, useGivenFiles } from './files';
import type { AssistantFile, AssistantInfo } from './logic';
import { OraLive } from './ora-icon';

/**
 * The layer a message field floats in, over the lower edge of the content
 * and with nothing behind it: touches beside it reach the content. It rides
 * the keyboard. `onSize` gives its height and the part of it that is the
 * safe area (the home indicator, the tab bar).
 */
export function FloatingLayer({
    children,
    onSize,
}: {
    children: ReactNode;
    onSize: (size: { height: number; inset: number }) => void;
}) {
    const [outer, setOuter] = useState(0);
    const [inner, setInner] = useState(0);
    const inset = Math.max(0, outer - inner);
    const tell = (o: number, i: number) => {
        if (o && i) onSize({ height: o, inset: Math.max(0, o - i) });
    };
    return (
        <KeyboardStickyView
            offset={{ closed: 0, opened: inset }}
            pointerEvents="box-none"
            style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}
        >
            <SafeAreaView
                edges={['bottom']}
                pointerEvents="box-none"
                onLayout={(e) => {
                    const h = e.nativeEvent.layout.height;
                    setOuter(h);
                    tell(h, inner);
                }}
            >
                <View
                    pointerEvents="box-none"
                    onLayout={(e) => {
                        const h = e.nativeEvent.layout.height;
                        setInner(h);
                        tell(outer, h);
                    }}
                >
                    {children}
                </View>
            </SafeAreaView>
        </KeyboardStickyView>
    );
}

/** The message field with its files, and the note that Ora can be wrong. */
export function Composer({
    info,
    running,
    note = true,
    onSend,
    onStop,
    onDraft,
}: {
    info: AssistantInfo | undefined;
    running?: boolean;
    /** The line under the field. */
    note?: boolean;
    onSend: (text: string, files: AssistantFile[]) => void;
    onStop?: () => void;
    /** What is being written. */
    onDraft?: (text: string) => void;
}) {
    const t = useT();
    const { colors, elevation, spacing } = useTheme();
    const [text, setText] = useState('');
    const given = useGivenFiles(info);
    const available = info?.available ?? false;
    const takesFiles = available && (info?.limits.max_files ?? 0) > 0;
    const ready =
        available &&
        !running &&
        !given.busy &&
        Boolean(text.trim() || given.sendable);
    const write = (v: string) => {
        setText(v);
        onDraft?.(v);
    };
    const submit = () => {
        if (!ready) return;
        const body = text.trim();
        write('');
        onSend(body, given.take());
    };
    return (
        <View
            pointerEvents="box-none"
            style={{
                width: '100%',
                maxWidth: 760,
                alignSelf: 'center',
                gap: 6,
                paddingHorizontal: spacing.lg,
                paddingBottom: spacing.sm,
            }}
        >
            <View
                style={[
                    elevation.medium,
                    {
                        borderRadius: 27,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.surfaceRaised,
                    },
                ]}
            >
                <GivenFiles
                    files={given.files}
                    blind={given.blind}
                    onRemove={given.remove}
                />
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'flex-end',
                        gap: spacing.xs,
                        padding: 6,
                    }}
                >
                    {takesFiles ? (
                        <ActionMenu
                            testID="assistant-attach"
                            label={t('assistant.files.add')}
                            title={t('assistant.files.add')}
                            items={[
                                {
                                    id: 'camera',
                                    title: t('library.fromCamera'),
                                    icon: 'camera',
                                },
                                {
                                    id: 'photos',
                                    title: t('library.fromPhotos'),
                                    icon: 'photo.on.rectangle',
                                },
                                {
                                    id: 'files',
                                    title: t('library.fromFiles'),
                                    icon: 'folder',
                                },
                            ]}
                            onSelect={(id) => void given.pick(id as FileSource)}
                        >
                            <View
                                style={{
                                    width: 40,
                                    height: 40,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                }}
                            >
                                <Paperclip color={colors.primary} size={21} />
                            </View>
                        </ActionMenu>
                    ) : null}
                    <TextInput
                        testID="assistant-input"
                        value={text}
                        onChangeText={write}
                        placeholder={t('assistant.placeholder')}
                        placeholderTextColor={colors.textMuted}
                        accessibilityLabel={t('assistant.placeholder')}
                        editable={available}
                        multiline
                        maxLength={info?.limits.max_message_length ?? 4000}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        selectionColor={colors.primary}
                        cursorColor={colors.primary}
                        style={[
                            systemType.body,
                            {
                                flex: 1,
                                minHeight: 40,
                                maxHeight: 140,
                                color: colors.text,
                                paddingHorizontal: takesFiles ? 4 : 12,
                                paddingTop: Platform.OS === 'ios' ? 9 : 8,
                                paddingBottom: 8,
                            },
                        ]}
                    />
                    {running ? (
                        <RoundButton
                            testID="assistant-stop"
                            icon={Square}
                            label={t('assistant.stop')}
                            onPress={() => onStop?.()}
                        />
                    ) : (
                        <RoundButton
                            testID="assistant-send"
                            icon={ArrowUp}
                            label={t('assistant.send')}
                            disabled={!ready}
                            onPress={submit}
                        />
                    )}
                </View>
            </View>
            {note ? (
                // Only as wide as its words, so it stays readable over them.
                <View
                    pointerEvents="none"
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        alignSelf: 'center',
                        gap: 5,
                        paddingHorizontal: 10,
                        paddingVertical: 2,
                        borderRadius: 12,
                        backgroundColor: colors.background,
                    }}
                >
                    <OraLive state="idle" size={16} />
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.caption2,
                            { color: colors.textMuted, flexShrink: 1 },
                        ]}
                    >
                        {t('assistant.disclaimer')}
                    </Text>
                </View>
            ) : null}
        </View>
    );
}

/** The round button of a floating field in the brand colour. */
export function RoundButton({
    icon: Icon,
    label,
    onPress,
    disabled,
    testID,
}: {
    icon: LucideIcon;
    label: string;
    onPress: () => void;
    disabled?: boolean;
    testID?: string;
}) {
    const { colors } = useTheme();
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled: Boolean(disabled) }}
            disabled={disabled}
            onPress={onPress}
            hitSlop={{ ...touchSlop(40), left: 2, right: 2 }}
            style={({ pressed }) => ({
                width: 40,
                height: 40,
                borderRadius: 20,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: disabled
                    ? colors.surfaceSunken
                    : colors.primary,
                opacity: pressed ? 0.8 : 1,
            })}
        >
            <Icon
                color={disabled ? colors.textMuted : colors.onPrimary}
                size={Icon === Square ? 16 : 20}
                fill={Icon === Square ? colors.onPrimary : 'none'}
            />
        </Pressable>
    );
}
