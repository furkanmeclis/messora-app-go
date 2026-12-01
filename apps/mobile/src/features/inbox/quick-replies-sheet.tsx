import { Pencil, Trash2, Zap } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import {
    MAX_FONT_SCALE,
    NativeSheet,
    SheetButton,
    SheetField,
    SheetRow,
    StateView,
    systemType,
    useToast,
} from '@/ui/kit';

import {
    normalizeShortcut,
    useQuickReplies,
    type QuickReply,
} from './quick-replies';

/** A small icon action inside a row. */
function RowAction({
    icon: Icon,
    label,
    onPress,
}: {
    icon: typeof Pencil;
    label: string;
    onPress: () => void;
}) {
    const { colors } = useTheme();
    return (
        <Pressable
            role="button"
            accessibilityLabel={label}
            hitSlop={6}
            onPress={onPress}
            style={{
                width: 36,
                height: 36,
                alignItems: 'center',
                justifyContent: 'center',
            }}
        >
            <Icon color={colors.textMuted} size={18} />
        </Pressable>
    );
}

/** Lists the workspace's quick replies; tap inserts, edit and delete in place. */
export function QuickRepliesSheet({
    visible,
    onClose,
    ws,
    onPick,
}: {
    visible: boolean;
    onClose: () => void;
    ws: string;
    onPick: (text: string) => void;
}) {
    const { t } = useI18n();
    const toast = useToast();
    const { colors, spacing } = useTheme();
    const quick = useQuickReplies(ws);
    const [editing, setEditing] = useState<Partial<QuickReply> | null>(null);

    const save = async () => {
        if (!editing?.shortcut?.trim() || !editing.text?.trim()) return;
        await quick.upsert({
            id: editing.id,
            shortcut: editing.shortcut,
            text: editing.text.trim(),
        });
        toast.show(t('inbox.quick.saved'), 'success');
        setEditing(null);
    };

    return (
        <NativeSheet
            testID="quick-replies-sheet"
            visible={visible}
            size="half"
            onClose={() => {
                setEditing(null);
                onClose();
            }}
            title={
                editing
                    ? editing.id
                        ? t('inbox.quick.edit')
                        : t('inbox.quick.add')
                    : t('inbox.quick.title')
            }
        >
            <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                    gap: spacing.md,
                    paddingBottom: spacing.xl,
                }}
            >
                {editing ? (
                    <View
                        style={{
                            gap: spacing.md,
                            paddingHorizontal: spacing.lg,
                        }}
                    >
                        <SheetField
                            testID="quick-shortcut"
                            label={t('inbox.quick.shortcut')}
                            hint={t('inbox.quick.shortcutHint')}
                            value={editing.shortcut ?? ''}
                            autoCapitalize="none"
                            autoCorrect={false}
                            onChangeText={(s) =>
                                setEditing((e) => ({
                                    ...e,
                                    shortcut: normalizeShortcut(s),
                                }))
                            }
                        />
                        <SheetField
                            testID="quick-text"
                            label={t('inbox.quick.text')}
                            value={editing.text ?? ''}
                            multiline
                            onChangeText={(text) =>
                                setEditing((e) => ({ ...e, text }))
                            }
                        />
                        <SheetButton
                            testID="quick-save"
                            label={t('common.save')}
                            disabled={
                                !editing.shortcut?.trim() ||
                                !editing.text?.trim()
                            }
                            onPress={() => void save()}
                        />
                        <SheetButton
                            plain
                            label={t('common.cancel')}
                            onPress={() => setEditing(null)}
                        />
                    </View>
                ) : (
                    <>
                        {quick.list.length === 0 ? (
                            <StateView
                                kind="empty"
                                icon={Zap}
                                title={t('inbox.quick.empty')}
                                body={t('inbox.quick.emptyBody')}
                            />
                        ) : (
                            quick.list.map((r) => (
                                <SheetRow
                                    key={r.id}
                                    title={`/${r.shortcut}`}
                                    subtitle={r.text}
                                    onPress={() => {
                                        onPick(r.text);
                                        onClose();
                                    }}
                                    trailing={
                                        <View style={{ flexDirection: 'row' }}>
                                            <RowAction
                                                icon={Pencil}
                                                label={t('common.edit')}
                                                onPress={() => setEditing(r)}
                                            />
                                            <RowAction
                                                icon={Trash2}
                                                label={t('common.delete')}
                                                onPress={() =>
                                                    void quick
                                                        .remove(r.id)
                                                        .then(() =>
                                                            toast.show(
                                                                t(
                                                                    'inbox.quick.deleted',
                                                                ),
                                                                'success',
                                                            ),
                                                        )
                                                }
                                            />
                                        </View>
                                    }
                                />
                            ))
                        )}
                        <SheetButton
                            testID="quick-add"
                            label={t('inbox.quick.add')}
                            style={{ marginHorizontal: spacing.lg }}
                            onPress={() =>
                                setEditing({ shortcut: '', text: '' })
                            }
                        />
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.footnote,
                                {
                                    color: colors.textMuted,
                                    textAlign: 'center',
                                    paddingHorizontal: spacing.lg,
                                },
                            ]}
                        >
                            {t('inbox.quick.local')}
                        </Text>
                    </>
                )}
            </ScrollView>
        </NativeSheet>
    );
}
