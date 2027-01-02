import {
    ChevronRight,
    CircleSlash,
    GitMerge,
    Minus,
    Pencil,
    Plus,
    Search,
    Trash2,
    Tag,
    Tags,
    X,
    type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan } from '@/api/use-api';
import { TAG_COLORS, tagColor, type TagColorName } from '@/design/tag-colors';
import { useTheme } from '@/design/theme';
import { TagDot } from '@/features/contacts/tag-picker';
import { useI18n } from '@/i18n/i18n';
import { fold } from '@/i18n/text';
import {
    FieldFrame,
    FilterChip,
    MAX_FONT_SCALE,
    NativeSheet,
    SheetButton,
    SheetRow,
    SheetSection,
    SheetText,
    systemType,
    TextField,
    useToast,
} from '@/ui/kit';

import {
    byGroup,
    cleanName,
    LABEL_GROUP_MAX,
    LABEL_NAME_MAX,
    MAX_CAMPAIGN_LABELS,
    nextColor,
    sameLabel,
    useAssignLabels,
    useCampaignLabels,
    useRemoveLabel,
    useSaveLabel,
    useSetCampaignLabels,
    type CampaignLabel,
    type CampaignLabelRef,
} from './labels-api';
import { count, type Campaign } from './model';

/** A label: its colour as a dot beside the name, never colour alone. */
function LabelChip({ name, color }: { name: string; color: string }) {
    const { colors, scheme } = useTheme();
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                maxWidth: '100%',
                paddingVertical: 2,
                paddingHorizontal: 8,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
            }}
        >
            <View
                style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: tagColor(color, scheme, colors.textMuted),
                }}
            />
            <Text
                numberOfLines={1}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.footnote,
                    { color: colors.text, flexShrink: 1 },
                ]}
            >
                {name}
            </Text>
        </View>
    );
}

/** A campaign's labels in a row that wraps; `max` keeps a list row low. */
export function LabelChips({
    labels,
    max,
}: {
    /** Undefined from a server older than labels. */
    labels: readonly CampaignLabelRef[] | undefined;
    max?: number;
}) {
    const { t } = useI18n();
    const { colors } = useTheme();
    if (!labels?.length) return null;
    const shown = max ? labels.slice(0, max) : labels;
    const rest = labels.length - shown.length;
    return (
        <View
            testID="campaign-labels"
            accessible
            accessibilityLabel={`${t('compare.x.labels')}: ${labels
                .map((l) => l.name)
                .join(', ')}`}
            style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 4,
            }}
        >
            {shown.map((l) => (
                <LabelChip key={l.id} name={l.name} color={l.color} />
            ))}
            {rest > 0 ? (
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.footnote, { color: colors.textMuted }]}
                >
                    +{rest}
                </Text>
            ) : null}
        </View>
    );
}

/**
 * Choosing labels: one field that searches and names a new label, and the
 * workspace's labels as checkboxes by group, with how many campaigns carry
 * them.
 */
export function LabelPicker({
    value,
    onChange,
    allowNew = true,
    max = MAX_CAMPAIGN_LABELS,
    hidden,
}: {
    value: readonly string[];
    onChange: (ids: string[]) => void;
    /** A name without a label can be created (needs `campaigns.create`). */
    allowNew?: boolean;
    max?: number;
    /** Labels that make no sense here (already chosen elsewhere). */
    hidden?: readonly string[];
}) {
    const { t, intl } = useI18n();
    const { colors } = useTheme();
    const can = useCan();
    const all = useCampaignLabels();
    const save = useSaveLabel();
    const [q, setQ] = useState('');
    const name = cleanName(q);
    const labels = all.labels.filter((l) => !hidden?.includes(l.id));
    const found = labels.filter((l) =>
        fold(`${l.name} ${l.group}`).includes(fold(name)),
    );
    const exact = all.labels.find((l) => sameLabel(l.name, name));
    const creates =
        allowNew && can('campaigns.create') && Boolean(name) && !exact;
    const full = value.length >= max;
    const toggle = (id: string) => {
        if (value.includes(id)) onChange(value.filter((x) => x !== id));
        else if (!full) onChange([...value, id]);
    };
    const create = () => {
        if (save.isPending) return;
        save.mutate(
            {
                body: {
                    name: name.slice(0, LABEL_NAME_MAX),
                    color: nextColor(all.labels.length),
                },
            },
            {
                onSuccess: (made) => {
                    if (!value.includes(made.id) && !full)
                        onChange([...value, made.id]);
                    setQ('');
                },
            },
        );
    };
    const submit = () => {
        const one =
            exact ?? (found.length === 1 && !creates ? found[0] : undefined);
        if (creates) create();
        else if (name && one) {
            toggle(one.id);
            setQ('');
        }
    };
    const groups = byGroup(found);
    const titled = groups.some((g) => g.group);
    return (
        <>
            <TextField
                testID="label-search"
                label={
                    allowNew
                        ? t('compare.labels.search')
                        : t('compare.labels.filter')
                }
                icon={Search}
                value={q}
                onChangeText={(v) => {
                    setQ(v);
                    save.reset();
                }}
                maxLength={LABEL_NAME_MAX}
                autoCorrect={false}
                returnKeyType="done"
                submitBehavior="submit"
                onSubmitEditing={submit}
                error={save.error ? errorMessage(t, save.error) : undefined}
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
            {creates ? (
                <SheetSection>
                    <SheetRow
                        testID="label-create"
                        icon={Plus}
                        title={t('compare.labels.create', { name })}
                        disabled={save.isPending}
                        onPress={create}
                    />
                </SheetSection>
            ) : null}
            {all.isPending ? (
                <SheetText kind="note">{t('common.loading')}</SheetText>
            ) : all.error && !all.loaded ? (
                <SheetText kind="note">
                    {all.missing
                        ? t('compare.unavailable')
                        : errorMessage(t, all.error)}
                </SheetText>
            ) : !labels.length && !name ? (
                <SheetText kind="note">
                    {allowNew
                        ? t('compare.labels.empty')
                        : t('compare.labels.none')}
                </SheetText>
            ) : !found.length && !creates ? (
                <SheetText kind="note">{t('compare.labels.none')}</SheetText>
            ) : null}
            {groups.map((g) => (
                <SheetSection
                    key={g.group}
                    title={
                        titled
                            ? g.group || t('compare.labels.noGroup')
                            : undefined
                    }
                >
                    {g.labels.map((l) => (
                        <SheetRow
                            key={l.id}
                            testID={`label-toggle-${l.id}`}
                            leading={<TagDot color={l.color} />}
                            title={l.name}
                            subtitle={t('compare.labels.used', {
                                count: count(l.campaigns, intl),
                            })}
                            choice="checkbox"
                            checked={value.includes(l.id)}
                            disabled={full && !value.includes(l.id)}
                            onPress={() => toggle(l.id)}
                        />
                    ))}
                </SheetSection>
            ))}
            {full && max === MAX_CAMPAIGN_LABELS ? (
                <SheetText kind="note">
                    {t('compare.labels.limit', { count: max })}
                </SheetText>
            ) : null}
        </>
    );
}

/** One campaign's labels, in any status. Mount it while it is open. */
export function CampaignLabelsSheet({
    campaign: c,
    onClose,
}: {
    campaign: Pick<Campaign, 'id' | 'name' | 'labels'>;
    onClose: () => void;
}) {
    const { t } = useI18n();
    const toast = useToast();
    const save = useSetCampaignLabels(c.id);
    const [ids, setIds] = useState(() => (c.labels ?? []).map((l) => l.id));
    return (
        <NativeSheet
            visible
            onClose={onClose}
            icon={Tags}
            title={t('compare.x.labels')}
            subtitle={c.name}
            size="full"
            testID="campaign-labels-sheet"
            error={save.error ? errorMessage(t, save.error) : null}
            action={{
                testID: 'campaign-labels-save',
                label: t('common.save'),
                loading: save.isPending,
                onPress: () =>
                    save.mutate(ids, {
                        onSuccess: () => {
                            toast.show(t('compare.labels.saved'), 'success');
                            onClose();
                        },
                    }),
            }}
        >
            <LabelPicker value={ids} onChange={setIds} />
        </NativeSheet>
    );
}

/** Labels for the selected campaigns: add them or take them off. */
export function BulkLabelsSheet({
    campaigns,
    onClose,
    onDone,
}: {
    campaigns: readonly string[];
    onClose: () => void;
    onDone: () => void;
}) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const toast = useToast();
    const assign = useAssignLabels();
    const [mode, setMode] = useState<'add' | 'remove'>('add');
    const [ids, setIds] = useState<string[]>([]);
    return (
        <NativeSheet
            visible
            onClose={onClose}
            icon={Tags}
            title={t('compare.x.labels')}
            subtitle={t('compare.app.selected', { count: campaigns.length })}
            size="full"
            testID="bulk-labels-sheet"
            error={assign.error ? errorMessage(t, assign.error) : null}
            action={{
                testID: 'bulk-labels-apply',
                label: t('common.save'),
                disabled: !ids.length,
                loading: assign.isPending,
                onPress: () =>
                    assign.mutate(
                        { campaign_ids: [...campaigns], [mode]: ids },
                        {
                            onSuccess: () => {
                                toast.show(
                                    t('compare.labels.saved'),
                                    'success',
                                );
                                onDone();
                            },
                        },
                    ),
            }}
        >
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                {(['add', 'remove'] as const).map((m) => (
                    <FilterChip
                        key={m}
                        testID={`bulk-labels-${m}`}
                        icon={m === 'add' ? Plus : Minus}
                        label={t(`compare.labels.${m}`)}
                        selected={mode === m}
                        onPress={() => {
                            setMode(m);
                            setIds([]);
                        }}
                    />
                ))}
            </View>
            <LabelPicker
                key={mode}
                value={ids}
                onChange={setIds}
                allowNew={mode === 'add'}
            />
        </NativeSheet>
    );
}

export type LabelFilterValue = {
    ids: string[];
    match: 'any' | 'all' | 'none';
};
export const NO_LABEL_FILTER: LabelFilterValue = { ids: [], match: 'any' };

export const isFiltered = (f: LabelFilterValue) =>
    f.match === 'none' || f.ids.length > 0;

const MATCH_ICON: Record<LabelFilterValue['match'], LucideIcon> = {
    any: Tag,
    all: Tags,
    none: CircleSlash,
};

/** The list's label filter: any of them, all of them, or without labels. */
export function LabelFilterSheet({
    value,
    onChange,
    onClose,
    onManage,
}: {
    value: LabelFilterValue;
    onChange: (v: LabelFilterValue) => void;
    onClose: () => void;
    onManage?: () => void;
}) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    return (
        <NativeSheet
            visible
            onClose={onClose}
            icon={Tags}
            title={t('compare.labels.filter')}
            size="full"
            testID="label-filter-sheet"
            action={{
                testID: 'label-filter-done',
                label: t('common.done'),
                onPress: onClose,
            }}
        >
            <View
                accessibilityLabel={t('compare.labels.match')}
                style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: spacing.sm,
                }}
            >
                {(['any', 'all', 'none'] as const).map((m) => (
                    <FilterChip
                        key={m}
                        testID={`label-match-${m}`}
                        icon={MATCH_ICON[m]}
                        label={t(
                            m === 'none'
                                ? 'compare.labels.unlabelled'
                                : `compare.labels.${m}`,
                        )}
                        selected={value.match === m}
                        onPress={() =>
                            onChange({
                                match: m,
                                ids: m === 'none' ? [] : value.ids,
                            })
                        }
                    />
                ))}
            </View>
            {isFiltered(value) ? (
                <SheetButton
                    plain
                    fit
                    icon={X}
                    testID="label-filter-clear"
                    label={t('compare.labels.clear')}
                    onPress={() => onChange(NO_LABEL_FILTER)}
                />
            ) : null}
            {value.match === 'none' ? null : (
                <LabelPicker
                    value={value.ids}
                    onChange={(ids) => onChange({ ...value, ids })}
                    allowNew={false}
                />
            )}
            {onManage ? (
                <SheetSection>
                    <SheetRow
                        testID="labels-manage"
                        icon={Pencil}
                        title={t('compare.labels.manage')}
                        chevron
                        onPress={onManage}
                    />
                </SheetSection>
            ) : null}
        </NativeSheet>
    );
}

type Page =
    | { kind: 'list' }
    | { kind: 'edit'; label?: CampaignLabel }
    | { kind: 'merge'; label: CampaignLabel }
    | { kind: 'delete'; label: CampaignLabel };

/** The workspace's labels: create, rename, recolour, group, merge, delete. */
export function ManageLabelsSheet({ onClose }: { onClose: () => void }) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const all = useCampaignLabels();
    const save = useSaveLabel();
    const remove = useRemoveLabel();
    const [page, setPage] = useState<Page>({ kind: 'list' });
    const [name, setName] = useState('');
    const [color, setColor] = useState('blue');
    const [group, setGroup] = useState('');
    const [into, setInto] = useState<string>();
    const open = (p: Page) => {
        save.reset();
        remove.reset();
        setInto(undefined);
        if (p.kind === 'edit') {
            setName(p.label?.name ?? '');
            setColor(p.label?.color ?? nextColor(all.labels.length));
            setGroup(p.label?.group ?? '');
        }
        setPage(p);
    };
    const back = () =>
        open(
            page.kind === 'merge' || page.kind === 'delete'
                ? { kind: 'edit', label: page.label }
                : { kind: 'list' },
        );
    // The list behind shows what changed (a toast would be under the sheet).
    const done = () => setPage({ kind: 'list' });
    const own = page.kind === 'list' ? undefined : page.label;
    const same = all.labels.find(
        (l) => l.id !== own?.id && name && sameLabel(l.name, name),
    );
    const failed = save.error ?? remove.error;
    const used = (l: CampaignLabel) => count(l.campaigns, intl);
    const groups = byGroup(all.labels);
    const names = groups.map((g) => g.group).filter(Boolean);
    const action =
        page.kind === 'edit'
            ? {
                  testID: 'label-save',
                  label: t('common.save'),
                  disabled: !cleanName(name) || Boolean(same),
                  loading: save.isPending,
                  onPress: () =>
                      save.mutate(
                          {
                              id: own?.id,
                              body: {
                                  name: cleanName(name),
                                  color,
                                  group: cleanName(group),
                              },
                          },
                          { onSuccess: done },
                      ),
              }
            : page.kind === 'merge'
              ? {
                    testID: 'label-merge-confirm',
                    icon: GitMerge,
                    label: t('compare.labels.merge'),
                    destructive: true,
                    disabled: !into,
                    loading: remove.isPending,
                    onPress: () =>
                        remove.mutate(
                            { id: page.label.id, into },
                            { onSuccess: done },
                        ),
                }
              : page.kind === 'delete'
                ? {
                      testID: 'label-delete-confirm',
                      icon: Trash2,
                      label: t('common.delete'),
                      destructive: true,
                      loading: remove.isPending,
                      onPress: () =>
                          remove.mutate(
                              { id: page.label.id },
                              { onSuccess: done },
                          ),
                  }
                : undefined;
    return (
        <NativeSheet
            visible
            onClose={onClose}
            onBack={page.kind === 'list' ? undefined : back}
            icon={
                page.kind === 'merge'
                    ? GitMerge
                    : page.kind === 'delete'
                      ? Trash2
                      : page.kind === 'edit'
                        ? own
                            ? Pencil
                            : Plus
                        : Tags
            }
            iconTone={page.kind === 'delete' ? 'danger' : undefined}
            title={
                page.kind === 'list'
                    ? t('compare.labels.title')
                    : page.kind === 'edit'
                      ? (own?.name ?? t('compare.labels.new'))
                      : page.kind === 'merge'
                        ? t('compare.labels.merge')
                        : t('compare.labels.deleteTitle', {
                              name: page.label.name,
                          })
            }
            size="full"
            testID="manage-labels-sheet"
            action={action}
            error={failed ? errorMessage(t, failed) : null}
        >
            {page.kind === 'list' ? (
                <>
                    <SheetText kind="note">
                        {t('compare.labels.hint')}
                    </SheetText>
                    <SheetButton
                        testID="label-new"
                        icon={Plus}
                        label={t('compare.labels.new')}
                        onPress={() => open({ kind: 'edit' })}
                    />
                    {groups.map((g) => (
                        <SheetSection
                            key={g.group}
                            title={
                                names.length
                                    ? g.group || t('compare.labels.noGroup')
                                    : undefined
                            }
                        >
                            {g.labels.map((l) => (
                                <SheetRow
                                    key={l.id}
                                    testID={`label-${l.id}`}
                                    leading={<TagDot color={l.color} />}
                                    title={l.name}
                                    subtitle={t('compare.labels.used', {
                                        count: used(l),
                                    })}
                                    chevron
                                    onPress={() =>
                                        open({ kind: 'edit', label: l })
                                    }
                                />
                            ))}
                        </SheetSection>
                    ))}
                </>
            ) : page.kind === 'edit' ? (
                <>
                    <TextField
                        testID="label-name"
                        label={t('compare.labels.name')}
                        value={name}
                        maxLength={LABEL_NAME_MAX}
                        onChangeText={setName}
                        error={
                            same
                                ? t('compare.labels.exists', {
                                      name: same.name,
                                  })
                                : undefined
                        }
                    />
                    <FieldFrame label={t('compare.labels.color')}>
                        <ColorChoice value={color} onChange={setColor} />
                    </FieldFrame>
                    <TextField
                        testID="label-group"
                        label={t('compare.labels.group')}
                        hint={t('compare.labels.groupHint')}
                        value={group}
                        maxLength={LABEL_GROUP_MAX}
                        onChangeText={setGroup}
                    />
                    {names.length ? (
                        <View
                            style={{
                                flexDirection: 'row',
                                flexWrap: 'wrap',
                                gap: spacing.sm,
                            }}
                        >
                            {names.map((g) => (
                                <FilterChip
                                    key={g}
                                    testID={`label-group-${g}`}
                                    label={g}
                                    selected={sameLabel(g, group)}
                                    onPress={() =>
                                        setGroup(sameLabel(g, group) ? '' : g)
                                    }
                                />
                            ))}
                        </View>
                    ) : null}
                    {own ? (
                        <SheetSection>
                            {all.labels.length > 1 ? (
                                <SheetRow
                                    testID="label-merge"
                                    icon={GitMerge}
                                    title={t('compare.labels.merge')}
                                    chevron
                                    onPress={() =>
                                        open({ kind: 'merge', label: own })
                                    }
                                />
                            ) : null}
                            <SheetRow
                                testID="label-delete"
                                icon={Trash2}
                                destructive
                                title={t('common.delete')}
                                onPress={() =>
                                    open({ kind: 'delete', label: own })
                                }
                            />
                        </SheetSection>
                    ) : null}
                </>
            ) : page.kind === 'merge' ? (
                <>
                    <SheetText>
                        {t('compare.labels.mergeText', {
                            name: page.label.name,
                            count: used(page.label),
                        })}
                    </SheetText>
                    <SheetSection title={t('compare.labels.mergeInto')}>
                        {all.labels
                            .filter((l) => l.id !== page.label.id)
                            .map((l) => (
                                <SheetRow
                                    key={l.id}
                                    testID={`label-into-${l.id}`}
                                    leading={<TagDot color={l.color} />}
                                    title={l.name}
                                    subtitle={l.group || undefined}
                                    choice="radio"
                                    checked={into === l.id}
                                    onPress={() => setInto(l.id)}
                                />
                            ))}
                    </SheetSection>
                </>
            ) : (
                <SheetText testID="label-delete-text">
                    {t('compare.labels.deleteText', {
                        count: used(page.label),
                    })}
                </SheetText>
            )}
        </NativeSheet>
    );
}

function ColorChoice({
    value,
    onChange,
}: {
    value: string;
    onChange: (color: string) => void;
}) {
    const { t } = useI18n();
    const { colors, scheme } = useTheme();
    return (
        <View
            role="radiogroup"
            accessibilityLabel={t('compare.labels.color')}
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}
        >
            {(Object.keys(TAG_COLORS[scheme]) as TagColorName[]).map((c) => (
                <Pressable
                    key={c}
                    testID={`label-color-${c}`}
                    role="radio"
                    accessibilityLabel={t(`compare.labels.colors.${c}`)}
                    accessibilityState={{ checked: c === value }}
                    onPress={() => onChange(c)}
                    style={{
                        width: 44,
                        height: 44,
                        borderRadius: 22,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderWidth: 2,
                        borderColor:
                            c === value ? colors.primary : 'transparent',
                    }}
                >
                    <View
                        style={{
                            width: 28,
                            height: 28,
                            borderRadius: 14,
                            backgroundColor: tagColor(
                                c,
                                scheme,
                                colors.textMuted,
                            ),
                        }}
                    />
                </Pressable>
            ))}
        </View>
    );
}

/** The labels as a row that opens their sheet (a campaign's page). */
export function LabelsRow({
    labels,
    onPress,
}: {
    labels: readonly CampaignLabelRef[] | undefined;
    /** Undefined when they may not be changed. */
    onPress?: () => void;
}) {
    const { t } = useI18n();
    const { colors, spacing } = useTheme();
    const body = (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                minHeight: 52,
                paddingHorizontal: spacing.lg,
                paddingVertical: 10,
            }}
        >
            <View style={{ flex: 1 }}>
                {labels?.length ? (
                    <LabelChips labels={labels} />
                ) : (
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[systemType.body, { color: colors.textMuted }]}
                    >
                        {t('compare.labels.none')}
                    </Text>
                )}
            </View>
            {onPress ? (
                <>
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[systemType.body, { color: colors.primary }]}
                    >
                        {t('compare.labels.edit')}
                    </Text>
                    <ChevronRight color={colors.textMuted} size={18} />
                </>
            ) : null}
        </View>
    );
    if (!onPress) return body;
    return (
        <Pressable
            testID="campaign-labels-edit"
            role="button"
            accessibilityLabel={[
                t('compare.labels.edit'),
                ...(labels ?? []).map((l) => l.name),
            ].join(', ')}
            onPress={onPress}
            android_ripple={{ color: colors.border }}
        >
            {body}
        </Pressable>
    );
}

/** The wizard's optional labels; nothing on a server older than labels. */
export function WizardLabels({
    value,
    onChange,
}: {
    value: readonly string[];
    onChange: (ids: string[]) => void;
}) {
    const { t } = useI18n();
    const { labels, supported } = useCampaignLabels();
    const [open, setOpen] = useState(false);
    if (!supported) return null;
    return (
        <>
            <SheetSection
                title={t('compare.x.labels')}
                footer={t('compare.labels.wizardHint')}
            >
                <LabelsRow
                    labels={labels.filter((l) => value.includes(l.id))}
                    onPress={() => setOpen(true)}
                />
            </SheetSection>
            {open ? (
                <NativeSheet
                    visible
                    onClose={() => setOpen(false)}
                    icon={Tags}
                    title={t('compare.x.labels')}
                    size="full"
                    testID="wizard-labels-sheet"
                    action={{
                        testID: 'wizard-labels-done',
                        label: t('common.done'),
                        onPress: () => setOpen(false),
                    }}
                >
                    <LabelPicker value={value} onChange={onChange} />
                </NativeSheet>
            ) : null}
        </>
    );
}
