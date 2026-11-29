import { Folder, Images, Lock, Tag, Users } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    RefreshControl,
    View,
    type LayoutChangeEvent,
} from 'react-native';

import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import {
    Chip,
    ChipRow,
    EmptyState,
    ErrorState,
    PressableScale,
    Skeleton,
    Text,
    TextField,
} from '@/ui';

import {
    flattenPages,
    useLibrary,
    useLibraryAssets,
    type LibraryFilter,
    type MediaAsset,
    type MediaKind,
} from './api';
import { AssetThumb } from './picker';

const KINDS: readonly MediaKind[] = ['image', 'video', 'document', 'audio'];

/** How many columns fit a width (tiles of about 110–160 dp). */
export function columnsFor(width: number): number {
    return Math.max(2, Math.min(8, Math.floor(width / 120)));
}

/**
 * The library's files as a grid: search, kind, folder and tag filters,
 * cursor pages while scrolling, pull to refresh.
 */
export function LibraryGrid({
    selectedId,
    onSelect,
}: {
    selectedId?: string;
    onSelect: (asset: MediaAsset) => void;
}) {
    const t = useT();
    const { colors, spacing, radius } = useTheme();
    const [filter, setFilter] = useState<LibraryFilter>({});
    const [q, setQ] = useState('');
    const [measured, setWidth] = useState(0);
    const layout = useLayout();
    // Until the column is measured, assume the window's list width.
    const width = measured || (layout.split ? layout.listWidth : layout.width);
    // The search goes out after typing pauses.
    useEffect(() => {
        const timer = setTimeout(
            () => setFilter((f) => (f.q === q ? f : { ...f, q })),
            350,
        );
        return () => clearTimeout(timer);
    }, [q]);
    const summary = useLibrary();
    const list = useLibraryAssets(filter);
    const assets = flattenPages(list.data);
    const cols = columnsFor(width || 360);
    const gap = spacing.sm;
    const pad = spacing.lg;
    const tile = width
        ? Math.floor((width - pad * 2 - gap * (cols - 1)) / cols)
        : 0;
    const set = (patch: Partial<LibraryFilter>) =>
        setFilter((f) => ({ ...f, ...patch }));
    const onLayout = (e: LayoutChangeEvent) => {
        const w = Math.round(e.nativeEvent.layout.width);
        if (w && w !== measured) setWidth(w);
    };
    const folders = summary.data?.folders ?? [];
    const tags = summary.data?.tags ?? [];

    const header = (
        <View style={{ gap: spacing.sm, paddingBottom: spacing.md }}>
            <TextField
                label={t('common.search')}
                value={q}
                onChangeText={setQ}
                placeholder={t('library.searchPlaceholder')}
                testID="library-search"
                returnKeyType="search"
            />
            <ChipRow>
                <Chip
                    label={t('library.kinds.all')}
                    selected={!filter.kind}
                    onPress={() => set({ kind: undefined })}
                />
                {KINDS.map((k) => (
                    <Chip
                        key={k}
                        testID={`library-kind-${k}`}
                        label={t(`library.kinds.${k}`)}
                        selected={filter.kind === k}
                        onPress={() =>
                            set({ kind: filter.kind === k ? undefined : k })
                        }
                    />
                ))}
                <Chip
                    icon={Users}
                    label={t('library.visibility.team')}
                    selected={filter.visibility === 'team'}
                    onPress={() =>
                        set({
                            visibility:
                                filter.visibility === 'team'
                                    ? undefined
                                    : 'team',
                        })
                    }
                />
                <Chip
                    icon={Lock}
                    label={t('library.visibility.private')}
                    selected={filter.visibility === 'private'}
                    onPress={() =>
                        set({
                            visibility:
                                filter.visibility === 'private'
                                    ? undefined
                                    : 'private',
                        })
                    }
                />
            </ChipRow>
            {folders.length > 0 ? (
                <ChipRow>
                    {folders.map((f) => (
                        <Chip
                            key={f}
                            icon={Folder}
                            label={f}
                            selected={filter.folder === f}
                            onPress={() =>
                                set({
                                    folder: filter.folder === f ? undefined : f,
                                })
                            }
                        />
                    ))}
                </ChipRow>
            ) : null}
            {tags.length > 0 ? (
                <ChipRow>
                    {tags.map((g) => (
                        <Chip
                            key={g}
                            icon={Tag}
                            label={g}
                            selected={filter.tag === g}
                            onPress={() =>
                                set({ tag: filter.tag === g ? undefined : g })
                            }
                        />
                    ))}
                </ChipRow>
            ) : null}
        </View>
    );

    if (list.isError && assets.length === 0)
        return <ErrorState onRetry={() => void list.refetch()} />;

    return (
        <View style={{ flex: 1 }} onLayout={onLayout} testID="library-grid">
            {tile > 0 ? (
                <FlatList
                    key={`cols-${cols}`}
                    data={assets}
                    numColumns={cols}
                    keyExtractor={(a) => a.id}
                    ListHeaderComponent={header}
                    contentContainerStyle={{
                        padding: pad,
                        paddingBottom: spacing.xxl,
                    }}
                    columnWrapperStyle={{ gap }}
                    ItemSeparatorComponent={() => (
                        <View style={{ height: gap }} />
                    )}
                    keyboardShouldPersistTaps="handled"
                    refreshControl={
                        <RefreshControl
                            refreshing={
                                list.isRefetching && !list.isFetchingNextPage
                            }
                            onRefresh={() => {
                                void list.refetch();
                                void summary.refetch();
                            }}
                            tintColor={colors.primary}
                        />
                    }
                    onEndReachedThreshold={0.5}
                    onEndReached={() => {
                        if (list.hasNextPage && !list.isFetchingNextPage)
                            void list.fetchNextPage();
                    }}
                    ListEmptyComponent={
                        list.isPending ? (
                            <View
                                style={{
                                    flexDirection: 'row',
                                    flexWrap: 'wrap',
                                    gap,
                                }}
                            >
                                {Array.from({ length: cols * 2 }, (_, i) => (
                                    <Skeleton
                                        key={i}
                                        width={tile}
                                        height={tile}
                                    />
                                ))}
                            </View>
                        ) : (
                            <EmptyState
                                icon={Images}
                                title={t('library.emptyTitle')}
                                body={t('library.emptyBody')}
                            />
                        )
                    }
                    ListFooterComponent={
                        list.isFetchingNextPage ? (
                            <ActivityIndicator
                                style={{ margin: spacing.lg }}
                                color={colors.primary}
                            />
                        ) : undefined
                    }
                    renderItem={({ item }) => (
                        <PressableScale
                            testID={`library-asset-${item.id}`}
                            role="button"
                            accessibilityLabel={`${item.name}, ${t(`library.kinds.${item.kind}`)}, ${t(`library.visibility.${item.visibility}`)}`}
                            accessibilityState={{
                                selected: item.id === selectedId,
                            }}
                            onPress={() => onSelect(item)}
                            style={{
                                width: tile,
                                gap: spacing.xxs,
                                borderRadius: radius.lg,
                                padding: item.id === selectedId ? 2 : 0,
                                backgroundColor:
                                    item.id === selectedId
                                        ? colors.primary
                                        : 'transparent',
                            }}
                        >
                            <View>
                                <AssetThumb
                                    asset={item}
                                    size={
                                        item.id === selectedId ? tile - 4 : tile
                                    }
                                />
                                {item.visibility === 'private' ? (
                                    <View
                                        style={{
                                            position: 'absolute',
                                            top: 6,
                                            right: 6,
                                            borderRadius: radius.full,
                                            backgroundColor: colors.surface,
                                            padding: 4,
                                        }}
                                    >
                                        <Lock
                                            color={colors.textMuted}
                                            size={12}
                                        />
                                    </View>
                                ) : null}
                            </View>
                            <Text
                                variant="caption"
                                numberOfLines={1}
                                color={
                                    item.id === selectedId
                                        ? 'onPrimary'
                                        : 'textMuted'
                                }
                                style={{ paddingHorizontal: 2 }}
                            >
                                {item.name}
                            </Text>
                        </PressableScale>
                    )}
                />
            ) : null}
        </View>
    );
}
