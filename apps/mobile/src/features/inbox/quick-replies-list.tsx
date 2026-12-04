import { Pencil, Plus, Slash, Trash2, Zap } from 'lucide-react-native';
import { AccessibilityInfo, Pressable, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import {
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

/** The reply being written: a new one has no id. */
export type QuickDraft = Partial<QuickReply>;

/**
 * The workspace's quick replies: a tap writes one into the composer; edit,
 * delete and add in place.
 */
export function QuickRepliesList({
    ws,
    editing,
    onEditing,
    onPick,
}: {
    ws: string;
    editing: QuickDraft | null;
    onEditing: (draft: QuickDraft | null) => void;
    onPick: (text: string) => void;
}) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const quick = useQuickReplies(ws);
    if (editing)
        return (
            <QuickReplyForm
                draft={editing}
                onChange={onEditing}
                onSave={async (r) => {
                    await quick.upsert(r);
                    AccessibilityInfo.announceForAccessibility(
                        t('inbox.quick.saved'),
                    );
                    onEditing(null);
                }}
            />
        );
    const remove = (r: QuickReply) =>
        void quick
            .remove(r.id)
            .then(() =>
                AccessibilityInfo.announceForAccessibility(
                    t('inbox.quick.deleted'),
                ),
            );
    return (
        <View style={{ gap: spacing.md }}>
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
                            testID={`quick-${r.shortcut}`}
                            icon={Zap}
                            title={`/${r.shortcut}`}
                            subtitle={r.text}
                            onPress={() => onPick(r.text)}
                            trailing={
                                <View style={{ flexDirection: 'row' }}>
                                    <RowAction
                                        icon={Pencil}
                                        label={t('common.edit')}
                                        onPress={() => onEditing(r)}
                                    />
                                    <RowAction
                                        icon={Trash2}
                                        label={t('common.delete')}
                                        onPress={() => remove(r)}
                                    />
                                </View>
                            }
                        />
                    ))}
                </SheetSection>
            )}
            <SheetButton
                testID="quick-add"
                icon={Plus}
                label={t('inbox.quick.add')}
                onPress={() => onEditing({ shortcut: '', text: '' })}
            />
            <SheetText kind="note">{t('inbox.quick.local')}</SheetText>
        </View>
    );
}

function QuickReplyForm({
    draft,
    onChange,
    onSave,
}: {
    draft: QuickDraft;
    onChange: (draft: QuickDraft) => void;
    onSave: (r: { id?: string; shortcut: string; text: string }) => void;
}) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const errors = useFormErrors<'shortcut' | 'text'>();
    const save = () => {
        const { shortcut, text } = draft;
        const ok = errors.check({
            shortcut: !shortcut?.trim() && t('inbox.quick.shortcutMissing'),
            text: !text?.trim() && t('inbox.quick.textMissing'),
        });
        if (!ok || !shortcut || !text) return;
        onSave({ id: draft.id, shortcut, text: text.trim() });
    };
    return (
        <View style={{ gap: spacing.lg }}>
            <TextField
                testID="quick-shortcut"
                label={t('inbox.quick.shortcut')}
                hint={t('inbox.quick.shortcutHint')}
                icon={Slash}
                value={draft.shortcut ?? ''}
                autoCapitalize="none"
                autoCorrect={false}
                onChangeText={(v) =>
                    onChange({ ...draft, shortcut: normalizeShortcut(v) })
                }
                {...errors.field('shortcut')}
            />
            <TextField
                testID="quick-text"
                label={t('inbox.quick.text')}
                value={draft.text ?? ''}
                multiline
                onChangeText={(text) => onChange({ ...draft, text })}
                {...errors.field('text')}
            />
            <SheetButton
                testID="quick-save"
                label={t('common.save')}
                onPress={save}
            />
        </View>
    );
}
