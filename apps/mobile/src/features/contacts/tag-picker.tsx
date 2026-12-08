import { Plus, Search, Tag as TagIcon, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { Schemas } from '@/api/client';
import { tagColor } from '@/design/tag-colors';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import {
    FilterChip,
    MAX_FONT_SCALE,
    NativeSheet,
    SheetRow,
    SheetSection,
    SheetText,
    systemType,
    TextField,
} from '@/ui/kit';

import { sameTag } from './helpers';
import type { BulkTagChoice } from './selection';

type Tag = Schemas['Tag'];

/** The API's limit for a tag's name. */
const TAG_NAME_MAX = 50;

/** A coloured dot for a tag. */
export function TagDot({ color }: { color?: string | null }) {
    const { colors, scheme } = useTheme();
    return (
        <View
            style={{
                width: 12,
                height: 12,
                borderRadius: 6,
                backgroundColor: tagColor(color, scheme, colors.textMuted),
            }}
        />
    );
}

/** A tag as a chip with its colour; with `onRemove` it has a cross. */
export function TagChip({
    name,
    color,
    onRemove,
    testID,
}: {
    name: string;
    color?: string | null;
    onRemove?: () => void;
    testID?: string;
}) {
    const t = useT();
    const { colors } = useTheme();
    const body = (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                minHeight: 34,
                maxWidth: '100%',
                paddingVertical: 4,
                paddingHorizontal: 12,
                borderRadius: 17,
                backgroundColor: colors.primarySoft,
            }}
        >
            <TagDot color={color} />
            <Text
                numberOfLines={1}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.subhead,
                    {
                        color: colors.onPrimarySoft,
                        fontWeight: '600',
                        flexShrink: 1,
                    },
                ]}
            >
                {name}
            </Text>
            {onRemove ? <X color={colors.onPrimarySoft} size={16} /> : null}
        </View>
    );
    if (!onRemove) return body;
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={t('contacts.removeTag', { name })}
            hitSlop={5}
            onPress={onRemove}
        >
            {body}
        </Pressable>
    );
}

/**
 * Choosing tags: the chosen ones as chips, one field that searches and
 * names a new tag, and the workspace's tags as checkboxes with how many
 * contacts have them. The value is the tags' names (`sameTag`).
 */
export function TagPicker({
    tags,
    value,
    onChange,
    allowNew = true,
}: {
    /** Undefined while they load. */
    tags: readonly Tag[] | undefined;
    value: readonly string[];
    onChange: (names: string[]) => void;
    /** A name without a tag can be picked: the tag is created. */
    allowNew?: boolean;
}) {
    const t = useT();
    const { colors, scheme, spacing } = useTheme();
    const [q, setQ] = useState('');
    const typed = q.trim();
    const all = tags ?? [];
    const isOn = (name: string) => value.some((v) => sameTag(v, name));
    const toggle = (name: string) =>
        onChange(
            isOn(name)
                ? value.filter((v) => !sameTag(v, name))
                : [...value, name],
        );
    const shown = all.filter((tag) =>
        tag.name.toLowerCase().includes(typed.toLowerCase()),
    );
    const create =
        allowNew &&
        Boolean(typed) &&
        !isOn(typed) &&
        !all.some((tag) => sameTag(tag.name, typed));
    const add = () => {
        toggle(typed);
        setQ('');
    };
    return (
        <>
            {value.length ? (
                <View
                    style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        gap: spacing.sm,
                    }}
                >
                    {value.map((name) => (
                        <TagChip
                            key={name}
                            testID={`tag-chip-${name}`}
                            name={name}
                            color={
                                all.find((tag) => sameTag(tag.name, name))
                                    ?.color
                            }
                            onRemove={() => toggle(name)}
                        />
                    ))}
                </View>
            ) : null}
            <TextField
                testID="tag-search"
                label={
                    allowNew
                        ? t('contacts.tagSearchOrNew')
                        : t('contacts.tagSearch')
                }
                placeholder={t('contacts.tagExample')}
                icon={Search}
                value={q}
                onChangeText={setQ}
                maxLength={TAG_NAME_MAX}
                autoCorrect={false}
                returnKeyType="done"
                submitBehavior="submit"
                onSubmitEditing={create ? add : undefined}
                trailing={
                    q ? (
                        <Pressable
                            role="button"
                            accessibilityLabel={t('common.clear')}
                            hitSlop={12}
                            onPress={() => setQ('')}
                        >
                            <X color={colors.textMuted} size={18} />
                        </Pressable>
                    ) : undefined
                }
            />
            <SheetSection>
                {create ? (
                    <SheetRow
                        testID="tag-create"
                        icon={Plus}
                        title={t('contacts.createTag', { name: typed })}
                        onPress={add}
                    />
                ) : null}
                {shown.map((tag) => (
                    <SheetRow
                        key={tag.id}
                        testID={`tag-toggle-${tag.id}`}
                        title={tag.name}
                        subtitle={t('contacts.count', {
                            count: tag.contact_count,
                        })}
                        leading={
                            <View
                                style={{
                                    width: 34,
                                    height: 34,
                                    borderRadius: 17,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    backgroundColor: colors.surfaceSunken,
                                }}
                            >
                                <TagIcon
                                    color={tagColor(
                                        tag.color,
                                        scheme,
                                        colors.textMuted,
                                    )}
                                    size={18}
                                />
                            </View>
                        }
                        choice="checkbox"
                        checked={isOn(tag.name)}
                        onPress={() => toggle(tag.name)}
                    />
                ))}
            </SheetSection>
            {tags && !shown.length && !create ? (
                <SheetText kind="note">
                    {all.length
                        ? t('contacts.tagNotFound')
                        : allowNew
                          ? t('contacts.tagNoneYet')
                          : t('contacts.noTags')}
                </SheetText>
            ) : null}
        </>
    );
}

/**
 * One contact's tags in a sheet. Mount it with a `key` per opening, so each
 * starts from the contact's own tags.
 */
export function TagSheet({
    visible,
    onClose,
    subtitle,
    tags,
    initial,
    onSave,
    saving,
    error,
}: {
    visible: boolean;
    onClose: () => void;
    /** Whose tags they are. */
    subtitle?: string;
    tags: readonly Tag[] | undefined;
    initial: readonly string[];
    onSave: (names: string[]) => void;
    saving?: boolean;
    /** Why saving failed. */
    error?: string | null;
}) {
    const t = useT();
    const [value, setValue] = useState<string[]>([...initial]);
    return (
        <NativeSheet
            visible={visible}
            onClose={onClose}
            title={t('contacts.tags')}
            subtitle={subtitle}
            size="half"
            testID="tag-sheet"
            error={error}
            action={{
                testID: 'tags-save',
                label: t('common.save'),
                loading: saving,
                onPress: () => onSave(value),
            }}
        >
            <TagPicker tags={tags} value={value} onChange={setValue} />
        </NativeSheet>
    );
}

/**
 * Tags for the selected contacts: add them or take them away. Mount it with
 * a `key` per opening so each starts with nothing picked.
 */
export function BulkTagSheet({
    visible,
    tags,
    subtitle,
    onClose,
    onApply,
}: {
    visible: boolean;
    tags: readonly Tag[] | undefined;
    /** How many contacts it is for. */
    subtitle: string;
    onClose: () => void;
    onApply: (choice: BulkTagChoice) => void;
}) {
    const t = useT();
    const { spacing } = useTheme();
    const [mode, setMode] = useState<'add' | 'remove'>('add');
    const [names, setNames] = useState<string[]>([]);
    const remove = mode === 'remove';
    // A new name cannot be taken away from anyone.
    const known = names.filter(
        (n) => !remove || tags?.some((tag) => sameTag(tag.name, n)),
    );
    return (
        <NativeSheet
            visible={visible}
            onClose={onClose}
            title={t('contacts.tags')}
            subtitle={subtitle}
            size="half"
            testID="bulk-tag-sheet"
            action={{
                testID: 'bulk-tags-apply',
                label: remove
                    ? t('contacts.bulkTagsRemove')
                    : t('contacts.bulkTagsApply'),
                disabled: known.length === 0,
                onPress: () => onApply({ mode, names: known }),
            }}
        >
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <FilterChip
                    testID="bulk-tag-mode-add"
                    label={t('contacts.bulkAddTag')}
                    selected={!remove}
                    onPress={() => setMode('add')}
                />
                <FilterChip
                    testID="bulk-tag-mode-remove"
                    label={t('contacts.bulkRemoveTag')}
                    selected={remove}
                    onPress={() => setMode('remove')}
                />
            </View>
            <TagPicker
                key={mode}
                tags={tags}
                value={known}
                onChange={setNames}
                allowNew={!remove}
            />
        </NativeSheet>
    );
}
