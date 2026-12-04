import { Pencil, Plus, Slash, Trash2, Zap } from 'lucide-react-native';
import { useState } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import {
    NativeSheet,
    SheetButton,
    SheetRow,
    SheetSection,
    SheetText,
    StateView,
    TextField,
    useFormErrors,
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
    const errors = useFormErrors<'shortcut' | 'text'>();
    const quick = useQuickReplies(ws);
    const [editing, setEditing] = useState<Partial<QuickReply> | null>(null);

    const save = async () => {
        if (!editing) return;
        const { shortcut, text } = editing;
        const ok = errors.check({
            shortcut: !shortcut?.trim() && t('inbox.quick.shortcutMissing'),
            text: !text?.trim() && t('inbox.quick.textMissing'),
        });
        if (!ok || !shortcut || !text) return;
        await quick.upsert({
            id: editing.id,
            shortcut,
            text: text.trim(),
        });
        AccessibilityInfo.announceForAccessibility(t('inbox.quick.saved'));
        setEditing(null);
    };

    const leave = () => {
        setEditing(null);
        errors.clear();
    };

    return (
        <NativeSheet
            testID="quick-replies-sheet"
            visible={visible}
            size="half"
            onClose={() => {
                leave();
                onClose();
            }}
            onBack={editing ? leave : undefined}
            title={
                editing
                    ? editing.id
                        ? t('inbox.quick.edit')
                        : t('inbox.quick.add')
                    : t('inbox.quick.title')
            }
            action={
                editing
                    ? {
                          testID: 'quick-save',
                          label: t('common.save'),
                          onPress: () => void save(),
                      }
                    : undefined
            }
            footer={
                editing ? undefined : (
                    <SheetButton
                        testID="quick-add"
                        icon={Plus}
                        label={t('inbox.quick.add')}
                        onPress={() => setEditing({ shortcut: '', text: '' })}
                    />
                )
            }
        >
            {editing ? (
                <>
                    <TextField
                        testID="quick-shortcut"
                        label={t('inbox.quick.shortcut')}
                        hint={t('inbox.quick.shortcutHint')}
                        icon={Slash}
                        value={editing.shortcut ?? ''}
                        autoCapitalize="none"
                        autoCorrect={false}
                        onChangeText={(s) =>
                            setEditing((e) => ({
                                ...e,
                                shortcut: normalizeShortcut(s),
                            }))
                        }
                        {...errors.field('shortcut')}
                    />
                    <TextField
                        testID="quick-text"
                        label={t('inbox.quick.text')}
                        value={editing.text ?? ''}
                        multiline
                        onChangeText={(text) =>
                            setEditing((e) => ({ ...e, text }))
                        }
                        {...errors.field('text')}
                    />
                </>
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
                        <SheetSection>
                            {quick.list.map((r) => (
                                <SheetRow
                                    key={r.id}
                                    icon={Zap}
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
                                                            AccessibilityInfo.announceForAccessibility(
                                                                t(
                                                                    'inbox.quick.deleted',
                                                                ),
                                                            ),
                                                        )
                                                }
                                            />
                                        </View>
                                    }
                                />
                            ))}
                        </SheetSection>
                    )}
                    <SheetText kind="note">{t('inbox.quick.local')}</SheetText>
                </>
            )}
        </NativeSheet>
    );
}
