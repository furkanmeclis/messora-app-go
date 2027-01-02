import { beforeUppercase } from '@/i18n/text';
import {
    ArrowUpDown,
    Building2,
    FileClock,
    Languages,
    LayoutTemplate,
    Plus,
    SearchX,
    Shapes,
    Tag,
    Trash2,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Platform, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { MyApprovalRequests } from '@/features/tickets/my-requests';
import { useI18n } from '@/i18n/i18n';
import {
    Cell,
    CellSeparator,
    ChipBar,
    ContextMenu,
    FilterChip,
    IconBox,
    MAX_FONT_SCALE,
    MenuChip,
    NativeList,
    SwipeCell,
    systemType,
    useConfirm,
    useToast,
    type SwipeAction,
} from '@/ui/kit';

import {
    useDeleteDraft,
    useTemplateDrafts,
    useTemplateList,
    useTemplateTags,
    useWhatsAppAccounts,
    type Template,
    type TemplateDraft,
} from './api';
import { browseTemplates, facet } from './browse';
import { useLastUsed } from './dates';
import { STATUSES } from './draft';
import { CATEGORIES, categoryLabel, statusIcon, statusLabel } from './labels';
import { languageName } from './languages';
import { searchWords } from './search';
import { ManageTagsSheet } from './tag-sheets';
import {
    sortTemplates,
    TEMPLATE_SORTS,
    useTemplateSort,
    type TemplateSort,
} from './sort';
import { TemplateCard } from './template-card';

const INSET = 16 + 40 + 12;

/** The tag menu's entry that opens the tags themselves. */
const MANAGE = 'manage';

function Overline({ children }: { children: string }) {
    const { colors, spacing } = useTheme();
    const { locale } = useI18n();
    return (
        <Text
            role="heading"
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[
                systemType.footnote,
                {
                    color: colors.textMuted,
                    paddingHorizontal: spacing.lg,
                    paddingTop: spacing.sm,
                    paddingBottom: spacing.xs,
                    textTransform: Platform.OS === 'ios' ? 'uppercase' : 'none',
                },
            ]}
        >
            {beforeUppercase(children, locale)}
        </Text>
    );
}

/** A saved draft: opens in the builder; swipe or long press to delete. */
function DraftRow({
    d,
    onOpen,
    onDelete,
}: {
    d: TemplateDraft;
    onOpen: (d: TemplateDraft) => void;
    onDelete: (d: TemplateDraft) => void;
}) {
    const { t, intl } = useI18n();
    const { colors } = useTheme();
    const del: SwipeAction = {
        key: 'delete',
        label: t('common.delete'),
        icon: Trash2,
        color: colors.danger,
        onPress: () => onDelete(d),
    };
    return (
        <SwipeCell trailing={[del]}>
            <ContextMenu
                title={d.name}
                items={[
                    {
                        id: 'open',
                        title: t('templates.drafts.open'),
                        icon: 'square.and.pencil',
                    },
                    {
                        id: 'delete',
                        title: t('templates.drafts.delete'),
                        icon: 'trash',
                        destructive: true,
                    },
                ]}
                onSelect={(id) => (id === 'open' ? onOpen(d) : onDelete(d))}
            >
                {({ onLongPress }) => (
                    <Cell
                        testID={`template-draft-${d.id}`}
                        leading={
                            <IconBox
                                icon={FileClock}
                                tone="neutral"
                                size={40}
                            />
                        }
                        title={d.name}
                        subtitle={`${languageName(d.language)} · ${categoryLabel(t, d.category)} · ${t(
                            'templates.drafts.updated',
                            { time: formatWhen(d.updated_at, intl) },
                        )}`}
                        accessibilityHint={t('templates.drafts.open')}
                        accessibilityActions={[
                            { name: 'delete', label: del.label },
                        ]}
                        onAccessibilityAction={(e) =>
                            e.nativeEvent.actionName === 'delete'
                                ? onDelete(d)
                                : undefined
                        }
                        onPress={() => onOpen(d)}
                        onLongPress={onLongPress}
                    />
                )}
            </ContextMenu>
        </SwipeCell>
    );
}

/**
 * Every template of the workspace with status, category and account
 * filters (the search text comes from the screen's native search bar),
 * and the saved drafts above them.
 */
export function TemplateList({
    selectedId,
    onSelect,
    onOpenDraft,
    onCreate,
    query = '',
}: {
    selectedId?: string;
    onSelect: (t: Template) => void;
    onOpenDraft: (d: TemplateDraft) => void;
    /** A new template, when the role may. */
    onCreate?: () => void;
    query?: string;
}) {
    const { t } = useI18n();
    const can = useCan();
    const toast = useToast();
    const confirm = useConfirm();
    const [status, setStatus] = useState<string | undefined>();
    const [category, setCategory] = useState<string | undefined>();
    const [language, setLanguage] = useState<string | undefined>();
    const [account, setAccount] = useState<string | undefined>();
    const [tagId, setTagId] = useState<string | undefined>();
    const [sort, setSort] = useTemplateSort();
    const lastUsed = useLastUsed(sort);
    const [managing, setManaging] = useState(false);
    const list = useTemplateList(account);
    const manage = can('templates.manage');
    const tags = useTemplateTags();
    // A deleted tag filters nothing.
    const tag = tags.data?.some((x) => x.id === tagId) ? tagId : undefined;
    const drafts = useTemplateDrafts(manage);
    const accounts = useWhatsAppAccounts(can('channels.read'));
    const deleteDraft = useDeleteDraft();
    const q = query.trim();
    const items = useMemo(
        () =>
            sortTemplates(
                browseTemplates(list.data ?? [], {
                    q,
                    status,
                    category,
                    language,
                    tag,
                }),
                sort,
            ),
        [list.data, q, status, category, language, tag, sort],
    );
    const words = useMemo(() => searchWords(q), [q]);
    const languages = useMemo(
        () => facet(list.data ?? [], (x) => x.language),
        [list.data],
    );
    const filtered = Boolean(q || status || category || language || tag);

    const confirmDeleteDraft = async (d: TemplateDraft) => {
        const ok = await confirm({
            title: t('templates.drafts.delete'),
            name: d.name,
            confirmLabel: t('common.delete'),
            deletes: true,
        });
        if (!ok) return;
        deleteDraft.mutate(d.id, {
            onSuccess: () =>
                toast.show(t('templates.drafts.deleted'), 'success'),
            onError: (e) => toast.show(errorMessage(t, e), 'error'),
        });
    };

    const create = onCreate && {
        label: t('templates.new'),
        icon: Plus,
        onPress: onCreate,
    };

    const header = (
        <View>
            <MyApprovalRequests />
            <ChipBar label={t('templates.filters')}>
                <FilterChip
                    testID="templates-status-all"
                    icon={LayoutTemplate}
                    label={t('templates.allStatuses')}
                    selected={!status}
                    onPress={() => setStatus(undefined)}
                />
                {STATUSES.map((s) => (
                    <FilterChip
                        key={s}
                        testID={`templates-status-${s}`}
                        icon={statusIcon(s)}
                        label={statusLabel(t, s)}
                        selected={status === s}
                        onPress={() => setStatus(status === s ? undefined : s)}
                    />
                ))}
            </ChipBar>
            <ChipBar label={t('templates.filters')}>
                <MenuChip
                    testID="templates-sort"
                    icon={ArrowUpDown}
                    label={t('templates.sort.label')}
                    value={sort}
                    allId="newest"
                    options={TEMPLATE_SORTS.map((s) => ({
                        id: s,
                        title: t(`templates.sort.${s}`),
                    }))}
                    onChange={(id) => setSort(id as TemplateSort)}
                />
                <MenuChip
                    testID="templates-category"
                    icon={Shapes}
                    label={t('templates.allCategories')}
                    value={category ?? '-'}
                    options={[
                        { id: '-', title: t('templates.allCategories') },
                        ...CATEGORIES.map((c) => ({
                            id: c,
                            title: categoryLabel(t, c),
                        })),
                    ]}
                    onChange={(id) => setCategory(id === '-' ? undefined : id)}
                />
                {languages.length > 1 ? (
                    <MenuChip
                        testID="templates-language"
                        icon={Languages}
                        label={t('templates.allLanguages')}
                        value={language ?? '-'}
                        options={[
                            { id: '-', title: t('templates.allLanguages') },
                            ...languages.map((l) => ({
                                id: l,
                                title: languageName(l),
                            })),
                        ]}
                        onChange={(id) =>
                            setLanguage(id === '-' ? undefined : id)
                        }
                    />
                ) : null}
                {tags.data && (tags.data.length || manage) ? (
                    <MenuChip
                        testID="templates-tag"
                        icon={Tag}
                        label={t('templates.tags.title')}
                        value={tag ?? '-'}
                        options={[
                            { id: '-', title: t('templates.tags.all') },
                            ...tags.data.map((x) => ({
                                id: x.id,
                                title: x.name,
                            })),
                            ...(manage
                                ? [
                                      {
                                          id: MANAGE,
                                          title: t('templates.tags.manage'),
                                          icon: 'pencil' as const,
                                      },
                                  ]
                                : []),
                        ]}
                        onChange={(id) =>
                            id === MANAGE
                                ? setManaging(true)
                                : setTagId(id === '-' ? undefined : id)
                        }
                    />
                ) : null}
                {(accounts.data?.length ?? 0) > 1 ? (
                    <MenuChip
                        testID="templates-account"
                        icon={Building2}
                        label={t('templates.allAccounts')}
                        value={account ?? '-'}
                        options={[
                            { id: '-', title: t('templates.allAccounts') },
                            ...accounts.data!.map((a) => ({
                                id: a.id,
                                title: a.name,
                            })),
                        ]}
                        onChange={(id) =>
                            setAccount(id === '-' ? undefined : id)
                        }
                    />
                ) : null}
            </ChipBar>
            {manage && (drafts.data?.length ?? 0) > 0 ? (
                <View testID="template-drafts">
                    <Overline>{t('templates.drafts.title')}</Overline>
                    {drafts.data!.map((d, i) => (
                        <View key={d.id}>
                            {i > 0 ? <CellSeparator inset={INSET} /> : null}
                            <DraftRow
                                d={d}
                                onOpen={onOpenDraft}
                                onDelete={(x) => void confirmDeleteDraft(x)}
                            />
                        </View>
                    ))}
                </View>
            ) : null}
            {list.data ? (
                <Overline>
                    {t('templates.count', { count: items.length })}
                </Overline>
            ) : null}
        </View>
    );

    return (
        <>
            <NativeList
                testID="templates-list"
                query={{
                    ...list,
                    refetch: () => {
                        void list.refetch();
                        void tags.refetch();
                        if (manage) void drafts.refetch();
                    },
                }}
                data={items}
                keyExtractor={(x) => x.id}
                extraData={`${selectedId}|${sort}|${words.join(' ')}`}
                header={header}
                separatorInset={null}
                empty={
                    filtered
                        ? { icon: SearchX, title: t('templates.emptyFiltered') }
                        : {
                              icon: LayoutTemplate,
                              title: t('templates.emptyTitle'),
                              body: t('templates.emptyBody'),
                              action: create,
                          }
                }
                renderItem={({ item }) => (
                    <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
                        <TemplateCard
                            testID={`template-row-${item.id}`}
                            template={item}
                            selected={item.id === selectedId}
                            words={words}
                            note={lastUsed(item)}
                            showAccount={(accounts.data?.length ?? 0) > 1}
                            onPress={onSelect}
                        />
                    </View>
                )}
            />
            {manage ? (
                <ManageTagsSheet
                    visible={managing}
                    onClose={() => setManaging(false)}
                />
            ) : null}
        </>
    );
}
