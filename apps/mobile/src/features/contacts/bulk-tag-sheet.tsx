import { Tag as TagIcon } from 'lucide-react-native';
import { useState } from 'react';

import type { Schemas } from '@/api/client';
import { useT } from '@/i18n/i18n';
import {
    NativeSheet,
    SheetRow,
    SheetSection,
    SheetText,
    TextField,
} from '@/ui/kit';

import type { BulkTagChoice } from './selection';
import { TagDot } from './tag-picker';

/** The API's limit for a tag's name. */
const TAG_NAME_MAX = 50;

/**
 * Tags to add to (or remove from) the selected contacts: check rows, and a
 * field for a new tag when adding. The header's button applies them.
 * Mount it with a `key` per opening so each starts empty.
 */
export function BulkTagSheet({
    mode,
    visible,
    tags,
    onClose,
    onApply,
}: {
    mode: 'add' | 'remove';
    visible: boolean;
    tags: Schemas['Tag'][] | undefined;
    onClose: () => void;
    onApply: (choice: BulkTagChoice) => void;
}) {
    const t = useT();
    const [picked, setPicked] = useState<string[]>([]);
    const [name, setName] = useState('');
    const newName = mode === 'add' ? name.trim() : '';
    const count = picked.length + (newName ? 1 : 0);
    return (
        <NativeSheet
            visible={visible}
            onClose={onClose}
            title={
                mode === 'remove'
                    ? t('contacts.bulkRemoveTag')
                    : t('contacts.bulkAddTag')
            }
            size="half"
            testID="bulk-tag-sheet"
            action={{
                testID: 'bulk-tags-apply',
                label:
                    mode === 'remove'
                        ? t('contacts.bulkTagsRemove')
                        : t('contacts.bulkTagsApply'),
                disabled: count === 0,
                onPress: () => onApply({ mode, tagIds: picked, newName }),
            }}
        >
            {mode === 'add' ? (
                <TextField
                    testID="bulk-tag-name"
                    label={t('contacts.bulkNewTag')}
                    hint={t('contacts.bulkNewTagHint')}
                    icon={TagIcon}
                    value={name}
                    onChangeText={setName}
                    maxLength={TAG_NAME_MAX}
                    autoCorrect={false}
                    returnKeyType="done"
                />
            ) : null}
            {tags && tags.length === 0 ? (
                <SheetText kind="note">{t('contacts.noTags')}</SheetText>
            ) : null}
            <SheetSection
                title={t('contacts.tags')}
                footer={
                    count > 0
                        ? t('contacts.bulkPickedTags', { count })
                        : undefined
                }
            >
                {(tags ?? []).map((tag) => {
                    const on = picked.includes(tag.id);
                    return (
                        <SheetRow
                            key={tag.id}
                            testID={`bulk-tag-${tag.id}`}
                            title={tag.name}
                            leading={<TagDot color={tag.color} />}
                            checked={on}
                            onPress={() =>
                                setPicked(
                                    on
                                        ? picked.filter((id) => id !== tag.id)
                                        : [...picked, tag.id],
                                )
                            }
                        />
                    );
                })}
            </SheetSection>
        </NativeSheet>
    );
}
