import { FileClock, LayoutTemplate, Trash2 } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Alert, FlatList, RefreshControl, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    Badge,
    Chip,
    ChipRow,
    EmptyState,
    ErrorState,
    IconButton,
    ListRow,
    SkeletonRow,
    Text,
    TextField,
    useToast,
} from '@/ui';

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

/**
 * Every template of the workspace with search, status, category and
 * account filters, and the saved drafts above them.
 */
export function TemplateList({
    selectedId,
    onSelect,
    onOpenDraft,
}: {
    selectedId?: string;
    onSelect: (t: Template) => void;
    onOpenDraft: (d: TemplateDraft) => void;
}) {
    const { t, intl } = useI18n();
    const can = useCan();
    const toast = useToast();
    const { colors, spacing } = useTheme();
    const [q, setQ] = useState('');
    const [status, setStatus] = useState<string | undefined>();
    const [category, setCategory] = useState<string | undefined>();
    const [account, setAccount] = useState<string | undefined>();
    const list = useTemplateList(account);
    const manage = can('templates.manage');
    const drafts = useTemplateDrafts(manage);
    const accounts = useWhatsAppAccounts(can('channels.read'));
    const deleteDraft = useDeleteDraft();
    const items = useMemo(
        () => filterTemplates(list.data ?? [], { q, status, category }),
        [list.data, q, status, category],
    );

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
        <View style={{ gap: spacing.sm, paddingBottom: spacing.sm }}>
            <View style={{ paddingHorizontal: spacing.lg }}>
                <TextField
                    testID="templates-search"
                    label={t('common.search')}
                    placeholder={t('templates.search')}
                    value={q}
                    onChangeText={setQ}
                    autoCapitalize="none"
                    autoCorrect={false}
                />
            </View>
            <ChipRow>
                <Chip
                    label={t('templates.allStatuses')}
                    selected={!status}
                    onPress={() => setStatus(undefined)}
                />
                {STATUSES.map((s) => (
                    <Chip
                        key={s}
                        testID={`templates-status-${s}`}
                        label={statusLabel(t, s)}
                        selected={status === s}
                        onPress={() => setStatus(status === s ? undefined : s)}
                    />
                ))}
            </ChipRow>
            <ChipRow>
                <Chip
                    label={t('templates.allCategories')}
                    selected={!category}
                    onPress={() => setCategory(undefined)}
                />
                {['MARKETING', 'UTILITY', 'AUTHENTICATION'].map((c) => (
                    <Chip
                        key={c}
                        label={categoryLabel(t, c)}
                        selected={category === c}
                        onPress={() =>
                            setCategory(category === c ? undefined : c)
                        }
                    />
                ))}
            </ChipRow>
            {(accounts.data?.length ?? 0) > 1 ? (
                <ChipRow>
                    <Chip
                        label={t('templates.allAccounts')}
                        selected={!account}
                        onPress={() => setAccount(undefined)}
                    />
                    {accounts.data!.map((a) => (
                        <Chip
                            key={a.id}
                            label={a.name}
                            selected={account === a.id}
                            onPress={() =>
                                setAccount(account === a.id ? undefined : a.id)
                            }
                        />
                    ))}
                </ChipRow>
            ) : null}
            {manage && (drafts.data?.length ?? 0) > 0 ? (
                <View testID="template-drafts" style={{ gap: spacing.xxs }}>
                    <Text
                        variant="overline"
                        color="textMuted"
                        style={{ paddingHorizontal: spacing.lg }}
                    >
                        {t('templates.drafts.title')}
                    </Text>
                    {drafts.data!.map((d) => (
                        <ListRow
                            key={d.id}
                            testID={`template-draft-${d.id}`}
                            title={d.name}
                            subtitle={`${d.language} · ${categoryLabel(t, d.category)} · ${t(
                                'templates.drafts.updated',
                                { time: formatWhen(d.updated_at, intl) },
                            )}`}
                            leading={
                                <FileClock color={colors.textMuted} size={20} />
                            }
                            accessibilityHint={t('templates.drafts.open')}
                            trailing={
                                <IconButton
                                    icon={Trash2}
                                    label={t('templates.drafts.delete')}
                                    tone="textMuted"
                                    onPress={() => confirmDeleteDraft(d)}
                                />
                            }
                            onPress={() => onOpenDraft(d)}
                        />
                    ))}
                </View>
            ) : null}
            {list.data ? (
                <Text
                    variant="caption"
                    color="textMuted"
                    style={{ paddingHorizontal: spacing.lg }}
                >
                    {t('templates.count', { count: items.length })}
                </Text>
            ) : null}
        </View>
    );

    if (list.isError && !list.data)
        return (
            <ErrorState
                body={errorMessage(t, list.error)}
                onRetry={() => void list.refetch()}
            />
        );

    return (
        <FlatList
            testID="templates-list"
            data={items}
            keyExtractor={(x) => x.id}
            ListHeaderComponent={header}
            refreshControl={
                <RefreshControl
                    refreshing={list.isRefetching}
                    onRefresh={() => {
                        void list.refetch();
                        void drafts.refetch();
                    }}
                />
            }
            ListEmptyComponent={
                list.isPending ? (
                    <View>
                        <SkeletonRow />
                        <SkeletonRow />
                        <SkeletonRow />
                    </View>
                ) : (
                    <EmptyState
                        icon={LayoutTemplate}
                        title={
                            q || status || category
                                ? t('templates.emptyFiltered')
                                : t('templates.emptyTitle')
                        }
                        body={
                            q || status || category
                                ? undefined
                                : t('templates.emptyBody')
                        }
                    />
                )
            }
            renderItem={({ item }) => (
                <ListRow
                    testID={`template-row-${item.id}`}
                    title={item.name}
                    subtitle={`${item.language} · ${categoryLabel(t, item.category)}${
                        item.account_name ? ` · ${item.account_name}` : ''
                    }`}
                    selected={item.id === selectedId}
                    leading={
                        <LayoutTemplate color={colors.primary} size={20} />
                    }
                    trailing={
                        <Badge
                            tone={statusTone(item.status)}
                            label={statusLabel(t, item.status)}
                        />
                    }
                    chevron
                    onPress={() => onSelect(item)}
                />
            )}
            contentContainerStyle={{ paddingBottom: spacing.xxl }}
        />
    );
}
