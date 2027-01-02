import {
    Check,
    Pencil,
    Plus,
    Search,
    Tag,
    Trash2,
    X,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { TAG_COLORS, tagColor, type TagColorName } from '@/design/tag-colors';
import { useTheme } from '@/design/theme';
import { sameTag } from '@/features/contacts/helpers';
import { TagChip, TagDot } from '@/features/contacts/tag-picker';
import { useT } from '@/i18n/i18n';
import { fold } from '@/i18n/text';
import {
    FieldFrame,
    NativeSheet,
    Notice,
    SheetActions,
    SheetButton,
    SheetRow,
    SheetSection,
    SheetText,
    TextField,
    useFormErrors,
} from '@/ui/kit';

import {
    useDeleteTemplateTag,
    useSaveTemplateTag,
    useSetTemplateTags,
    useTemplateTags,
    type Template,
    type TemplateTag,
} from './api';

/** The API's limits. */
const NAME_MAX = 60;
const TAGS_PER_TEMPLATE = 20;

const COLORS = Object.keys(TAG_COLORS.light) as TagColorName[];

/** A field that searches the tags and names a new one. */
function TagSearch({
    value,
    onChange,
    onSubmit,
}: {
    value: string;
    onChange: (v: string) => void;
    onSubmit?: () => void;
}) {
    const t = useT();
    const { colors } = useTheme();
    return (
        <TextField
            testID="template-tag-search"
            label={t('templates.tags.searchOrNew')}
            placeholder={t('templates.tags.example')}
            icon={Search}
            value={value}
            onChangeText={onChange}
            maxLength={NAME_MAX}
            autoCorrect={false}
            returnKeyType="done"
            submitBehavior="submit"
            onSubmitEditing={onSubmit}
            trailing={
                value ? (
                    <Pressable
                        role="button"
                        accessibilityLabel={t('common.clear')}
                        hitSlop={12}
                        onPress={() => onChange('')}
                    >
                        <X color={colors.textMuted} size={18} />
                    </Pressable>
                ) : undefined
            }
        />
    );
}

/** The tags matching what was typed, and whether it can become a new one. */
function useTagSearch(tags: readonly TemplateTag[]) {
    const [q, setQ] = useState('');
    const typed = q.trim();
    return {
        q,
        setQ,
        typed,
        shown: tags.filter((x) => fold(x.name).includes(fold(typed))),
        isNew: Boolean(typed) && !tags.some((x) => sameTag(x.name, typed)),
    };
}

/** A new tag gets a colour that is not used yet, while there is one. */
function nextColor(tags: readonly TemplateTag[]): TagColorName {
    return (
        COLORS.find((c) => c !== 'gray' && !tags.some((x) => x.color === c)) ??
        'gray'
    );
}

/**
 * One template's tags: checkboxes, and a field that also creates a tag.
 * Mount it with a `key` per opening, so each starts from its own tags.
 */
export function TemplateTagsSheet({
    visible,
    onClose,
    template,
}: {
    visible: boolean;
    onClose: () => void;
    template: Template;
}) {
    const t = useT();
    const { spacing } = useTheme();
    const list = useTemplateTags(visible);
    const create = useSaveTemplateTag();
    const save = useSetTemplateTags(template.id);
    const [ids, setIds] = useState(() =>
        (template.tags ?? []).map((x) => x.id),
    );
    const [created, setCreated] = useState<TemplateTag[]>([]);
    const known = list.data ?? [];
    // A tag made here, until the list is read again.
    const tags = [
        ...known,
        ...created.filter((x) => !known.some((k) => k.id === x.id)),
    ];
    const s = useTagSearch(tags);
    const chosen = tags.filter((x) => ids.includes(x.id));
    const full = chosen.length >= TAGS_PER_TEMPLATE;
    const toggle = (id: string) =>
        setIds(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
    const add = () => {
        if (create.isPending) return;
        create.mutate(
            { name: s.typed, color: nextColor(tags) },
            {
                onSuccess: (x) => {
                    setCreated((c) => [...c, x]);
                    setIds((v) => (v.includes(x.id) ? v : [...v, x.id]));
                    s.setQ('');
                },
            },
        );
    };
    const failed = save.error ?? create.error ?? list.error;
    return (
        <NativeSheet
            visible={visible}
            onClose={onClose}
            icon={Tag}
            title={t('templates.tags.title')}
            subtitle={template.name}
            size="half"
            testID="template-tags-sheet"
            error={failed ? errorMessage(t, failed) : null}
            action={{
                testID: 'template-tags-save',
                label: t('common.save'),
                loading: save.isPending,
                disabled: !list.data || create.isPending,
                onPress: () =>
                    save.mutate(
                        chosen.map((x) => x.id),
                        { onSuccess: onClose },
                    ),
            }}
        >
            {chosen.length ? (
                <View
                    style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        gap: spacing.sm,
                    }}
                >
                    {chosen.map((x) => (
                        <TagChip
                            key={x.id}
                            testID={`template-tag-chip-${x.id}`}
                            name={x.name}
                            color={x.color}
                            onRemove={() => toggle(x.id)}
                        />
                    ))}
                </View>
            ) : null}
            <TagSearch
                value={s.q}
                onChange={s.setQ}
                onSubmit={s.isNew && !full ? add : undefined}
            />
            {full ? (
                <Notice
                    title={t('templates.tags.max', { max: TAGS_PER_TEMPLATE })}
                />
            ) : null}
            <SheetSection>
                {s.isNew && !full ? (
                    <SheetRow
                        testID="template-tag-create"
                        icon={Plus}
                        title={t('templates.tags.create', { name: s.typed })}
                        disabled={create.isPending}
                        onPress={add}
                    />
                ) : null}
                {s.shown.map((x) => (
                    <SheetRow
                        key={x.id}
                        testID={`template-tag-toggle-${x.id}`}
                        leading={<TagDot color={x.color} />}
                        title={x.name}
                        subtitle={t('templates.count', {
                            count: x.template_count,
                        })}
                        choice="checkbox"
                        checked={ids.includes(x.id)}
                        disabled={full && !ids.includes(x.id)}
                        onPress={() => toggle(x.id)}
                    />
                ))}
            </SheetSection>
            {list.data && !tags.length && !s.typed ? (
                <SheetText kind="note">{t('templates.tags.none')}</SheetText>
            ) : null}
            <SheetText kind="note">{t('templates.tags.hint')}</SheetText>
        </NativeSheet>
    );
}

/**
 * The workspace's template tags: create one, and behind each its name, its
 * colour and deleting it.
 */
export function ManageTagsSheet({
    visible,
    onClose,
}: {
    visible: boolean;
    onClose: () => void;
}) {
    const t = useT();
    const list = useTemplateTags(visible);
    const create = useSaveTemplateTag();
    const [open, setOpen] = useState<TemplateTag | null>(null);
    const tags = list.data ?? [];
    const s = useTagSearch(tags);
    const close = () => {
        setOpen(null);
        s.setQ('');
        onClose();
    };
    const add = () => {
        if (!create.isPending)
            create.mutate(
                { name: s.typed, color: nextColor(tags) },
                { onSuccess: () => s.setQ('') },
            );
    };
    if (open)
        return (
            <TagForm
                key={open.id}
                visible={visible}
                tag={open}
                onBack={() => setOpen(null)}
                onClose={close}
            />
        );
    const failed = create.error ?? list.error;
    return (
        <NativeSheet
            visible={visible}
            onClose={close}
            icon={Tag}
            title={t('templates.tags.manage')}
            size="half"
            testID="manage-tags-sheet"
            error={failed ? errorMessage(t, failed) : null}
        >
            <TagSearch
                value={s.q}
                onChange={s.setQ}
                onSubmit={s.isNew ? add : undefined}
            />
            <SheetSection>
                {s.isNew ? (
                    <SheetRow
                        testID="template-tag-create"
                        icon={Plus}
                        title={t('templates.tags.create', { name: s.typed })}
                        disabled={create.isPending}
                        onPress={add}
                    />
                ) : null}
                {s.shown.map((x) => (
                    <SheetRow
                        key={x.id}
                        testID={`template-tag-edit-${x.id}`}
                        leading={<TagDot color={x.color} />}
                        title={x.name}
                        subtitle={t('templates.count', {
                            count: x.template_count,
                        })}
                        chevron
                        onPress={() => setOpen(x)}
                    />
                ))}
            </SheetSection>
            {list.data && !tags.length && !s.typed ? (
                <SheetText kind="note">{t('templates.tags.none')}</SheetText>
            ) : null}
            <SheetText kind="note">{t('templates.tags.hint')}</SheetText>
        </NativeSheet>
    );
}

function TagForm({
    visible,
    tag,
    onBack,
    onClose,
}: {
    visible: boolean;
    tag: TemplateTag;
    onBack: () => void;
    onClose: () => void;
}) {
    const t = useT();
    const { colors, scheme, spacing } = useTheme();
    const save = useSaveTemplateTag();
    const del = useDeleteTemplateTag();
    const form = useFormErrors<'name'>();
    const [name, setName] = useState(tag.name);
    const [color, setColor] = useState(tag.color);
    const [asking, setAsking] = useState(false);
    const failed = save.error ?? del.error;
    return (
        <NativeSheet
            visible={visible}
            onClose={onClose}
            onBack={onBack}
            icon={Pencil}
            title={t('templates.tags.editTitle')}
            subtitle={tag.name}
            size="half"
            testID="template-tag-form"
            error={failed ? errorMessage(t, failed) : null}
            action={{
                testID: 'template-tag-save',
                label: t('common.save'),
                loading: save.isPending,
                onPress: () => {
                    const ok = form.check(
                        name.trim()
                            ? {}
                            : { name: t('templates.tags.nameRequired') },
                    );
                    if (ok)
                        save.mutate(
                            { id: tag.id, name: name.trim(), color },
                            { onSuccess: onBack },
                        );
                },
            }}
        >
            <TextField
                testID="template-tag-name"
                label={t('templates.tags.name')}
                value={name}
                maxLength={NAME_MAX}
                autoCorrect={false}
                onChangeText={setName}
                {...form.field('name')}
            />
            <FieldFrame label={t('templates.tags.color')}>
                <View
                    role="radiogroup"
                    style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        gap: spacing.md,
                    }}
                >
                    {COLORS.map((c) => (
                        <Pressable
                            key={c}
                            testID={`template-tag-color-${c}`}
                            role="radio"
                            accessibilityLabel={t(`templates.tags.colors.${c}`)}
                            accessibilityState={{ checked: c === color }}
                            onPress={() => setColor(c)}
                            style={{
                                width: 44,
                                height: 44,
                                borderRadius: 22,
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderWidth: 2,
                                borderColor:
                                    c === color ? colors.text : 'transparent',
                            }}
                        >
                            <View
                                style={{
                                    width: 34,
                                    height: 34,
                                    borderRadius: 17,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    backgroundColor: tagColor(
                                        c,
                                        scheme,
                                        colors.textMuted,
                                    ),
                                }}
                            >
                                {c === color ? (
                                    // Dark: it stands out on all twelve.
                                    <Check
                                        color="#0B0C11"
                                        size={20}
                                        strokeWidth={3}
                                    />
                                ) : null}
                            </View>
                        </Pressable>
                    ))}
                </View>
            </FieldFrame>
            {asking ? (
                <>
                    <Notice
                        tone="danger"
                        title={t('templates.tags.deleteTitle', {
                            name: tag.name,
                        })}
                        body={t('templates.tags.deleteBody')}
                    />
                    <SheetActions>
                        <SheetButton
                            plain
                            icon={X}
                            label={t('common.cancel')}
                            onPress={() => setAsking(false)}
                        />
                        <SheetButton
                            destructive
                            testID="template-tag-delete-confirm"
                            icon={Trash2}
                            label={t('templates.tags.delete')}
                            loading={del.isPending}
                            onPress={() =>
                                del.mutate(tag.id, { onSuccess: onBack })
                            }
                        />
                    </SheetActions>
                </>
            ) : (
                <SheetButton
                    plain
                    destructive
                    fit
                    testID="template-tag-delete"
                    icon={Trash2}
                    label={t('templates.tags.delete')}
                    onPress={() => setAsking(true)}
                />
            )}
        </NativeSheet>
    );
}

/** A template's tags on its page, and the way to change them. */
export function TemplateTagsSection({
    template,
    canChange,
}: {
    template: Template;
    canChange: boolean;
}) {
    const t = useT();
    const { spacing } = useTheme();
    const list = useTemplateTags(canChange);
    const [sheet, setSheet] = useState({ open: false, n: 0 });
    const tags = template.tags ?? [];
    // An older server has no tags at all.
    const change = canChange && Boolean(list.data);
    if (!tags.length && !change) return null;
    return (
        <>
            <SheetSection
                testID="template-tags"
                title={t('templates.tags.title')}
            >
                {tags.length ? (
                    <View
                        style={{
                            flexDirection: 'row',
                            flexWrap: 'wrap',
                            gap: spacing.sm,
                            padding: spacing.lg,
                        }}
                    >
                        {tags.map((x) => (
                            <TagChip key={x.id} name={x.name} color={x.color} />
                        ))}
                    </View>
                ) : null}
                {change ? (
                    <SheetRow
                        testID="template-tags-change"
                        icon={Pencil}
                        title={t('templates.tags.change')}
                        chevron
                        onPress={() =>
                            setSheet((s) => ({ open: true, n: s.n + 1 }))
                        }
                    />
                ) : null}
            </SheetSection>
            {change ? (
                <TemplateTagsSheet
                    key={sheet.n}
                    visible={sheet.open}
                    onClose={() => setSheet((s) => ({ ...s, open: false }))}
                    template={template}
                />
            ) : null}
        </>
    );
}
