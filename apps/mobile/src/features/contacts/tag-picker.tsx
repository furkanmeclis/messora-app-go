import { ScrollView, Text, View } from 'react-native';

import type { Schemas } from '@/api/client';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import {
    HeaderTextButton,
    MAX_FONT_SCALE,
    NativeSheet,
    SheetRow,
    systemType,
} from '@/ui/kit';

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
}) {
    const t = useT();
    const { colors, spacing } = useTheme();
    return (
        <NativeSheet
            visible={visible}
            onClose={onClose}
            title={t('contacts.editTags')}
            size="half"
            testID="tag-sheet"
            headerRight={
                <HeaderTextButton
                    testID="tags-save"
                    label={saveLabel ?? t('common.save')}
                    prominent
                    loading={saving}
                    onPress={onSave}
                />
            }
        >
            <ScrollView
                accessibilityLabel={t('contacts.tags')}
                contentContainerStyle={{ paddingBottom: spacing.xl }}
            >
                {tags.length === 0 ? (
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            { color: colors.textMuted, padding: spacing.lg },
                        ]}
                    >
                        {t('contacts.noTags')}
                    </Text>
                ) : (
                    tags.map((tag) => {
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
                                            ? value.filter(
                                                  (id) => id !== tag.id,
                                              )
                                            : [...value, tag.id],
                                    )
                                }
                            />
                        );
                    })
                )}
            </ScrollView>
        </NativeSheet>
    );
}
