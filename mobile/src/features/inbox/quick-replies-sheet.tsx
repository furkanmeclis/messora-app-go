import { Pencil, Plus, Trash2, Zap } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import {
    Button,
    EmptyState,
    IconButton,
    ListRow,
    Sheet,
    Text,
    TextField,
    useToast,
} from '@/ui';

import {
    normalizeShortcut,
    useQuickReplies,
    type QuickReply,
} from './quick-replies';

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
        <Sheet
            visible={visible}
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
            <View style={{ paddingHorizontal: spacing.md, gap: spacing.md }}>
                {editing ? (
                    <>
                        <TextField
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
                        <TextField
                            label={t('inbox.quick.text')}
                            value={editing.text ?? ''}
                            multiline
                            style={{ minHeight: 110, textAlignVertical: 'top' }}
                            onChangeText={(text) =>
                                setEditing((e) => ({ ...e, text }))
                            }
                        />
                        <View
                            style={{
                                flexDirection: 'row',
                                gap: spacing.sm,
                                justifyContent: 'flex-end',
                            }}
                        >
                            <Button
                                label={t('common.cancel')}
                                variant="ghost"
                                onPress={() => setEditing(null)}
                            />
                            <Button
                                label={t('common.save')}
                                disabled={
                                    !editing.shortcut?.trim() ||
                                    !editing.text?.trim()
                                }
                                onPress={() => void save()}
                            />
                        </View>
                    </>
                ) : (
                    <>
                        {quick.list.length === 0 ? (
                            <EmptyState
                                icon={Zap}
                                title={t('inbox.quick.empty')}
                                body={t('inbox.quick.emptyBody')}
                            />
                        ) : (
                            quick.list.map((r) => (
                                <ListRow
                                    key={r.id}
                                    title={`/${r.shortcut}`}
                                    subtitle={r.text}
                                    onPress={() => {
                                        onPick(r.text);
                                        onClose();
                                    }}
                                    trailing={
                                        <View style={{ flexDirection: 'row' }}>
                                            <IconButton
                                                icon={Pencil}
                                                label={t('common.edit')}
                                                tone="textMuted"
                                                size={16}
                                                onPress={() => setEditing(r)}
                                            />
                                            <IconButton
                                                icon={Trash2}
                                                label={t('common.delete')}
                                                tone="textMuted"
                                                size={16}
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
                        <Button
                            label={t('inbox.quick.add')}
                            icon={Plus}
                            variant="secondary"
                            block
                            onPress={() =>
                                setEditing({ shortcut: '', text: '' })
                            }
                        />
                        <Text
                            variant="caption"
                            color="textMuted"
                            align="center"
                        >
                            {t('inbox.quick.local')}
                        </Text>
                    </>
                )}
            </View>
            <View
                style={{
                    height: spacing.md,
                    backgroundColor: colors.surfaceRaised,
                }}
            />
        </Sheet>
    );
}
