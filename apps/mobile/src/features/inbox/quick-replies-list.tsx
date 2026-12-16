import { Pencil, Plus, Slash, Trash2, Upload, Zap } from 'lucide-react-native';
import { useState } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan } from '@/api/use-api';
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
    useToast,
} from '@/ui/kit';

import {
    dismissDeviceOffer,
    normalizeShortcut,
    useDeviceReplyOffer,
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
export type QuickDraft = { id?: string; shortcut: string; body: string };

/**
 * The team's quick replies: a tap writes one into the composer. Owners,
 * admins and managers also edit, delete and add (the same list the panel
 * shows). Replies kept on this device by older versions are offered for
 * upload once.
 */
export function QuickRepliesList({
    editing,
    onEditing,
    onPick,
}: {
    editing: QuickDraft | null;
    onEditing: (draft: QuickDraft | null) => void;
    onPick: (reply: QuickReply) => void;
}) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const toast = useToast();
    const can = useCan();
    const manage = can('quick_replies.manage');
    const quick = useQuickReplies();
    const offer = useDeviceReplyOffer(manage);
    const [busy, setBusy] = useState(false);
    if (editing)
        return (
            <QuickReplyForm
                draft={editing}
                onChange={onEditing}
                onSave={async (r) => {
                    try {
                        await quick.save(r);
                        AccessibilityInfo.announceForAccessibility(
                            t('inbox.quick.saved'),
                        );
                        onEditing(null);
                    } catch (err) {
                        toast.show(errorMessage(t, err), 'error');
                    }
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
            )
            .catch((err: unknown) => toast.show(errorMessage(t, err), 'error'));
    const device = offer.data ?? [];
    const upload = async () => {
        setBusy(true);
        try {
            await quick.upload(device);
            await offer.refetch();
            toast.show(t('inbox.quick.uploaded'), 'success');
        } catch (err) {
            toast.show(errorMessage(t, err), 'error');
        } finally {
            setBusy(false);
        }
    };
    return (
        <View style={{ gap: spacing.md }}>
            {device.length > 0 ? (
                <SheetSection
                    title={t('inbox.quick.offerTitle')}
                    footer={t('inbox.quick.offerBody', {
                        count: device.length,
                    })}
                >
                    <SheetButton
                        testID="quick-offer-upload"
                        icon={Upload}
                        label={t('inbox.quick.offerUpload')}
                        disabled={busy}
                        onPress={() => void upload()}
                    />
                    <SheetButton
                        testID="quick-offer-skip"
                        label={t('inbox.quick.offerSkip')}
                        disabled={busy}
                        onPress={() =>
                            void dismissDeviceOffer(quick.workspaceId).then(
                                () => offer.refetch(),
                            )
                        }
                    />
                </SheetSection>
            ) : null}
            {quick.list.length === 0 ? (
                <StateView
                    kind="empty"
                    icon={Zap}
                    title={t('inbox.quick.empty')}
                    body={t(
                        manage
                            ? 'inbox.quick.emptyBody'
                            : 'inbox.quick.emptyReadOnly',
                    )}
                />
            ) : (
                <SheetSection>
                    {quick.list.map((r) => (
                        <SheetRow
                            key={r.id}
                            testID={`quick-${r.shortcut}`}
                            icon={Zap}
                            title={`/${r.shortcut}`}
                            subtitle={r.body}
                            onPress={() => onPick(r)}
                            trailing={
                                manage ? (
                                    <View style={{ flexDirection: 'row' }}>
                                        <RowAction
                                            icon={Pencil}
                                            label={t('common.edit')}
                                            onPress={() =>
                                                onEditing({
                                                    id: r.id,
                                                    shortcut: r.shortcut,
                                                    body: r.body,
                                                })
                                            }
                                        />
                                        <RowAction
                                            icon={Trash2}
                                            label={t('common.delete')}
                                            onPress={() => remove(r)}
                                        />
                                    </View>
                                ) : undefined
                            }
                        />
                    ))}
                </SheetSection>
            )}
            {manage ? (
                <SheetButton
                    testID="quick-add"
                    icon={Plus}
                    label={t('inbox.quick.add')}
                    onPress={() => onEditing({ shortcut: '', body: '' })}
                />
            ) : null}
            <SheetText kind="note">{t('inbox.quick.team')}</SheetText>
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
    onSave: (r: { id?: string; shortcut: string; body: string }) => void;
}) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const errors = useFormErrors<'shortcut' | 'text'>();
    const save = () => {
        const { shortcut, body } = draft;
        const ok = errors.check({
            shortcut: !shortcut.trim() && t('inbox.quick.shortcutMissing'),
            text: !body.trim() && t('inbox.quick.textMissing'),
        });
        if (!ok) return;
        onSave({ id: draft.id, shortcut, body: body.trim() });
    };
    return (
        <View style={{ gap: spacing.lg }}>
            <TextField
                testID="quick-shortcut"
                label={t('inbox.quick.shortcut')}
                hint={t('inbox.quick.shortcutHint')}
                icon={Slash}
                value={draft.shortcut}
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
                hint={t('inbox.quick.variables')}
                value={draft.body}
                multiline
                onChangeText={(body) => onChange({ ...draft, body })}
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
