import { View } from 'react-native';

import type { Schemas } from '@/api/client';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { Button, Chip, Sheet, Text } from '@/ui';

/** Tag chips to toggle (forms and the detail's tag sheet). */
export function TagChips({
    tags,
    value,
    onChange,
}: {
    tags: Schemas['Tag'][];
    value: string[];
    onChange: (ids: string[]) => void;
}) {
    const t = useT();
    const { spacing } = useTheme();
    if (tags.length === 0)
        return (
            <Text variant="caption" color="textMuted">
                {t('contacts.noTags')}
            </Text>
        );
    return (
        <View
            accessibilityLabel={t('contacts.tags')}
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}
        >
            {tags.map((tag) => {
                const on = value.includes(tag.id);
                return (
                    <Chip
                        key={tag.id}
                        testID={`tag-toggle-${tag.id}`}
                        label={tag.name}
                        color={tag.color}
                        selected={on}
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
        </View>
    );
}

/** A sheet that edits a contact's tags and saves them at once. */
export function TagSheet({
    visible,
    onClose,
    tags,
    value,
    onChange,
    onSave,
    saving,
}: {
    visible: boolean;
    onClose: () => void;
    tags: Schemas['Tag'][];
    value: string[];
    onChange: (ids: string[]) => void;
    onSave: () => void;
    saving: boolean;
}) {
    const t = useT();
    const { spacing } = useTheme();
    return (
        <Sheet
            visible={visible}
            onClose={onClose}
            title={t('contacts.editTags')}
        >
            <View style={{ padding: spacing.md, gap: spacing.lg }}>
                <TagChips tags={tags} value={value} onChange={onChange} />
                <Button
                    testID="tags-save"
                    label={t('common.save')}
                    block
                    loading={saving}
                    onPress={onSave}
                />
            </View>
        </Sheet>
    );
}
