import { View } from 'react-native';

import type { Schemas } from '@/api/client';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { NativeSheet, SheetRow, SheetSection, SheetText } from '@/ui/kit';

/** A coloured dot for a tag. */
export function TagDot({ color }: { color?: string | null }) {
    const { colors } = useTheme();
    return (
        <View
            style={{
                width: 12,
                height: 12,
                borderRadius: 6,
                backgroundColor: color || colors.textMuted,
            }}
        />
    );
}

/**
 * A native sheet with the workspace's tags as check rows. The choice is
 * kept in `value` and applied by the header's Save (`onSave`), so the
 * detail saves at once and the form keeps it until its own save.
 */
export function TagSheet({
    visible,
    onClose,
    tags,
    value,
    onChange,
    onSave,
    saving,
    saveLabel,
    error,
}: {
    visible: boolean;
    onClose: () => void;
    tags: Schemas['Tag'][];
    value: string[];
    onChange: (ids: string[]) => void;
    onSave: () => void;
    saving?: boolean;
    /** The confirming action's name (Save, Done). */
    saveLabel?: string;
    /** Why saving failed. */
    error?: string | null;
}) {
    const t = useT();
    return (
        <NativeSheet
            visible={visible}
            onClose={onClose}
            title={t('contacts.editTags')}
            size="half"
            testID="tag-sheet"
            error={error}
            action={{
                testID: 'tags-save',
                label: saveLabel ?? t('common.save'),
                loading: saving,
                onPress: onSave,
            }}
        >
            {tags.length === 0 ? (
                <SheetText kind="note">{t('contacts.noTags')}</SheetText>
            ) : null}
            <SheetSection>
                {tags.map((tag) => {
                    const on = value.includes(tag.id);
                    return (
                        <SheetRow
                            key={tag.id}
                            testID={`tag-toggle-${tag.id}`}
                            title={tag.name}
                            leading={<TagDot color={tag.color} />}
                            checked={on}
                            onPress={() =>
                                onChange(
                                    on
                                        ? value.filter((id) => id !== tag.id)
                                        : [...value, tag.id],
                                )
                            }
                        />
                    );
                })}
            </SheetSection>
        </NativeSheet>
    );
}
