import { Contact as ContactIcon, SearchX } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    RefreshControl,
    View,
} from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTags } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import {
    Avatar,
    Chip,
    ChipRow,
    EmptyState,
    ErrorState,
    ListRow,
    SkeletonRow,
    Text,
} from '@/ui';

import { useContactList } from './api';
import { displayName, formatPhone, type Contact } from './helpers';
import { SearchField, useDebounced } from './parts';

/**
 * Searchable, tag-filtered contact list with infinite scroll and pull to
 * refresh. `selectedId` highlights the row shown beside it on tablets.
 */
export function ContactList({
    selectedId,
    onSelect,
}: {
    selectedId?: string;
    onSelect: (c: Contact) => void;
}) {
    const t = useT();
    const { colors, spacing } = useTheme();
    const [search, setSearch] = useState('');
    const [tagId, setTagId] = useState<string | undefined>();
    const q = useDebounced(search.trim(), 300);
    const tags = useTags();
    const list = useContactList({ q, tagId });
    const items = useMemo(
        () => list.data?.pages.flatMap((p) => p.data) ?? [],
        [list.data],
    );
    const total = list.data?.pages[0]?.meta.total;
    const filtered = Boolean(q || tagId);

    const header = (
        <View style={{ gap: spacing.sm, paddingTop: spacing.xs }}>
            <View style={{ paddingHorizontal: spacing.lg }}>
                <SearchField
                    testID="contacts-search"
                    value={search}
                    onChangeText={setSearch}
                    label={t('contacts.searchLabel')}
                    placeholder={t('contacts.searchPlaceholder')}
                />
            </View>
            {tags.data && tags.data.length > 0 ? (
                <View accessibilityLabel={t('contacts.tagsFilter')}>
                    <ChipRow>
                        <Chip
                            label={t('contacts.allTags')}
                            selected={!tagId}
                            onPress={() => setTagId(undefined)}
                        />
                        {tags.data.map((tag) => (
                            <Chip
                                key={tag.id}
                                testID={`contacts-tag-${tag.id}`}
                                label={tag.name}
                                color={tag.color}
                                selected={tagId === tag.id}
                                onPress={() =>
                                    setTagId(
                                        tagId === tag.id ? undefined : tag.id,
                                    )
                                }
                            />
                        ))}
                    </ChipRow>
                </View>
            ) : null}
            {typeof total === 'number' ? (
                <Text
                    variant="caption"
                    color="textMuted"
                    style={{ paddingHorizontal: spacing.lg }}
                >
                    {t('contacts.count', { count: total })}
                </Text>
            ) : null}
        </View>
    );

    let empty;
    if (list.isPending)
        empty = (
            <View testID="contacts-loading">
                <SkeletonRow />
                <SkeletonRow />
                <SkeletonRow />
                <SkeletonRow />
            </View>
        );
    else if (list.isError && items.length === 0)
        empty = (
            <ErrorState
                body={errorMessage(t, list.error)}
                onRetry={() => void list.refetch()}
            />
        );
    else
        empty = filtered ? (
            <EmptyState
                icon={SearchX}
                title={t('contacts.noResults')}
                body={t('contacts.noResultsBody')}
            />
        ) : (
            <EmptyState
                icon={ContactIcon}
                title={t('contacts.emptyTitle')}
                body={t('contacts.emptyBody')}
            />
        );

    return (
        <FlatList
            testID="contacts-list"
            data={items}
            keyExtractor={(c) => c.id}
            ListHeaderComponent={header}
            ListEmptyComponent={empty}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={{
                paddingBottom: spacing.xxl,
                gap: spacing.xxs,
                flexGrow: 1,
            }}
            onEndReachedThreshold={0.4}
            onEndReached={() => {
                if (list.hasNextPage && !list.isFetchingNextPage)
                    void list.fetchNextPage();
            }}
            refreshControl={
                <RefreshControl
                    refreshing={list.isRefetching && !list.isFetchingNextPage}
                    onRefresh={() => void list.refetch()}
                    tintColor={colors.primary}
                    colors={[colors.primary]}
                />
            }
            ListFooterComponent={
                list.isFetchingNextPage ? (
                    <View
                        accessibilityLabel={t('states.loadMore')}
                        style={{ padding: spacing.lg }}
                    >
                        <ActivityIndicator color={colors.primary} />
                    </View>
                ) : undefined
            }
            renderItem={({ item }) => (
                <View style={{ paddingHorizontal: spacing.sm }}>
                    <ListRow
                        testID={`contact-row-${item.id}`}
                        title={displayName(item)}
                        subtitle={[
                            formatPhone(item.phone),
                            ...item.tags.slice(0, 3).map((tag) => tag.name),
                        ].join(' · ')}
                        leading={<Avatar name={displayName(item)} size={40} />}
                        selected={item.id === selectedId}
                        chevron={!selectedId}
                        onPress={() => onSelect(item)}
                    />
                </View>
            )}
        />
    );
}
