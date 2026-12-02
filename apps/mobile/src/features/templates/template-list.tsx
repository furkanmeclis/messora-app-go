import { beforeUppercase } from '@/i18n/text';
import {
    FileClock,
    LayoutTemplate,
    SearchX,
    Trash2,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Alert, Platform, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { StatusPill } from '@/features/campaigns/pills';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    Cell,
    CellSeparator,
    ChipBar,
    ContextMenu,
    FilterChip,
    MAX_FONT_SCALE,
    MenuChip,
    NativeList,
    SwipeCell,
    systemType,
    useToast,
    type SwipeAction,
} from '@/ui/kit';

import {
    useDeleteDraft,
    useTemplateDrafts,
    useTemplateList,
    useWhatsAppAccounts,
    type Template,
    type TemplateDraft,
} from './api';
import { filterTemplates, STATUSES, statusTone } from './draft';

export function statusLabel(
    t: (k: MessageKey) => string,
    status: string,
): string {
    const s = status.toUpperCase();
    return (STATUSES as readonly string[]).includes(s) || s === 'DRAFT'
        ? t(`templates.statuses.${s}` as MessageKey)
        : status;
}

export function categoryLabel(
    t: (k: MessageKey) => string,
    category: string,
): string {
    const c = category.toUpperCase();
    return ['MARKETING', 'UTILITY', 'AUTHENTICATION'].includes(c)
        ? t(`templates.categories.${c}` as MessageKey)
        : category;
}

const CATEGORIES = ['MARKETING', 'UTILITY', 'AUTHENTICATION'] as const;
const INSET = 16 + 40 + 12;

/** A round mark before a template or draft row. */
function Mark({ draft }: { draft?: boolean }) {
    const { colors } = useTheme();
    const Icon = draft ? FileClock : LayoutTemplate;
    return (
        <View
            style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: draft
                    ? colors.surfaceSunken
                    : colors.primarySoft,
            }}
        >
            <Icon
                color={draft ? colors.textMuted : colors.onPrimarySoft}
                size={20}
            />
        </View>
    );
}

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
                        leading={<Mark draft />}
                        title={d.name}
                        subtitle={`${d.language} · ${categoryLabel(t, d.category)} · ${t(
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
    query = '',
}: {
    selectedId?: string;
    onSelect: (t: Template) => void;
    onOpenDraft: (d: TemplateDraft) => void;
    query?: string;
}) {
    const { t } = useI18n();
    const can = useCan();
    const toast = useToast();
    const [status, setStatus] = useState<string | undefined>();
    const [category, setCategory] = useState<string | undefined>();
    const [account, setAccount] = useState<string | undefined>();
    const list = useTemplateList(account);
    const manage = can('templates.manage');
    const drafts = useTemplateDrafts(manage);
    const accounts = useWhatsAppAccounts(can('channels.read'));
    const deleteDraft = useDeleteDraft();
    const q = query.trim();
    const items = useMemo(
        () => filterTemplates(list.data ?? [], { q, status, category }),
        [list.data, q, status, category],
    );
    const filtered = Boolean(q || status || category);

    const confirmDeleteDraft = (d: TemplateDraft) =>
        Alert.alert(t('templates.drafts.delete'), d.name, [
            { text: t('common.cancel'), style: 'cancel' },
            {
                text: t('common.delete'),
                style: 'destructive',
                onPress: () =>
                    deleteDraft.mutate(d.id, {
                        onSuccess: () =>
                            toast.show(
                                t('templates.drafts.deleted'),
                                'success',
                            ),
                        onError: (e) => toast.show(errorMessage(t, e), 'error'),
                    }),
            },
        ]);

    const header = (
        <View>
            <ChipBar label={t('templates.filters')}>
                <FilterChip
                    testID="templates-status-all"
                    label={t('templates.allStatuses')}
                    selected={!status}
                    onPress={() => setStatus(undefined)}
                />
                {STATUSES.map((s) => (
                    <FilterChip
                        key={s}
                        testID={`templates-status-${s}`}
                        label={statusLabel(t, s)}
                        selected={status === s}
                        onPress={() => setStatus(status === s ? undefined : s)}
                    />
                ))}
            </ChipBar>
            <ChipBar label={t('templates.filters')}>
                <MenuChip
                    testID="templates-category"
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
                {(accounts.data?.length ?? 0) > 1 ? (
                    <MenuChip
                        testID="templates-account"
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
                                onDelete={confirmDeleteDraft}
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
        <NativeList
            testID="templates-list"
            query={{
                ...list,
                refetch: () => {
                    void list.refetch();
                    if (manage) void drafts.refetch();
                },
            }}
            data={items}
            keyExtractor={(x) => x.id}
            extraData={selectedId}
            header={header}
            separatorInset={INSET}
            empty={
                filtered
                    ? { icon: SearchX, title: t('templates.emptyFiltered') }
                    : {
                          icon: LayoutTemplate,
                          title: t('templates.emptyTitle'),
                          body: t('templates.emptyBody'),
                      }
            }
            renderItem={({ item }) => (
                <Cell
                    testID={`template-row-${item.id}`}
                    leading={<Mark />}
                    title={item.name}
                    subtitle={`${item.language} · ${categoryLabel(t, item.category)}${
                        item.account_name ? ` · ${item.account_name}` : ''
                    }`}
                    accessibilityLabel={`${item.name}, ${statusLabel(t, item.status)}, ${item.language}, ${categoryLabel(t, item.category)}`}
                    selected={item.id === selectedId}
                    accessories={
                        <StatusPill
                            tone={statusTone(item.status)}
                            label={statusLabel(t, item.status)}
                        />
                    }
                    onPress={() => onSelect(item)}
                />
            )}
        />
    );
}
