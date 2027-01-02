import { FlashList } from '@shopify/flash-list';
import * as Clipboard from 'expo-clipboard';
import {
    Folder,
    Images,
    LayoutGrid,
    Lock,
    Play,
    SearchX,
    Tag,
    Upload,
    Users,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
    Pressable,
    Share,
    Text,
    View,
    type LayoutChangeEvent,
} from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { fileBadge } from '@/features/inbox/media';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    ChipBar,
    ContextMenu,
    FilterChip,
    MAX_FONT_SCALE,
    MenuChip,
    StateView,
    systemType,
    useBottomSpace,
    useBrandRefresh,
    useToast,
    type MenuItem,
} from '@/ui/kit';

import {
    flattenPages,
    useAssetLink,
    useLibrary,
    useLibraryAssets,
    type LibraryFilter,
    type MediaAsset,
    type MediaKind,
} from './api';
import { formatDurationMs } from './detail-format';
import { AssetThumb, KIND_ICON } from './picker';

const KINDS: readonly MediaKind[] = ['image', 'video', 'document', 'audio'];

/**
 * The small label on a tile: a video's or audio's length, a document's
 * type ("PDF"); nothing for photos.
 */
export function tileBadge(a: MediaAsset): string {
    if (a.kind === 'video' || a.kind === 'audio')
        return formatDurationMs(a.duration_ms);
    if (a.kind === 'document') return fileBadge(a.name, a.mime_type);
    return '';
}

/** How many columns fit a width (tiles of about 110–160 dp). */
export function columnsFor(width: number): number {
    return Math.max(2, Math.min(8, Math.floor(width / 120)));
}

/**
 * The library's files as a grid on FlashList: kind, sharing, folder and
 * tag filters (the search comes from the screen's native search bar),
 * cursor pages while scrolling, pull to refresh, a long-press menu. The
 * column count grows with the width (tablets, the split view).
 */
export function LibraryGrid({
    selectedId,
    onSelect,
    onUpload,
    query = '',
}: {
    selectedId?: string;
    onSelect: (asset: MediaAsset) => void;
    /** Adding a file, when the role may. */
    onUpload?: () => void;
    query?: string;
}) {
    const { t, intl } = useI18n();
    const toast = useToast();
    const { colors, spacing } = useTheme();
    const bottom = useBottomSpace();
    const [picked, setFilter] = useState<Omit<LibraryFilter, 'q'>>({});
    const filter = useMemo(
        () => ({ ...picked, q: query.trim() || undefined }),
        [picked, query],
    );
    const [measured, setWidth] = useState(0);
    const layout = useLayout();
    // Until the column is measured, assume the window's list width.
    const width = measured || (layout.split ? layout.listWidth : layout.width);
    const summary = useLibrary();
    const list = useLibraryAssets(filter);
    const link = useAssetLink();
    const assets = flattenPages(list.data);
    const cols = columnsFor(width || 360);
    const gap = spacing.sm;
    const pad = spacing.lg;
    const tile = Math.floor((width - pad * 2 - gap * (cols - 1)) / cols);
    const set = (patch: Partial<LibraryFilter>) =>
        setFilter((f) => ({ ...f, ...patch }));
    const onLayout = (e: LayoutChangeEvent) => {
        const w = Math.round(e.nativeEvent.layout.width);
        if (w && w !== measured) setWidth(w);
    };
    const folders = summary.data?.folders ?? [];
    const tags = summary.data?.tags ?? [];
    const filtered = Boolean(
        filter.q ||
        filter.kind ||
        filter.visibility ||
        filter.folder ||
        filter.tag,
    );

    const shareLink = (a: MediaAsset) =>
        link.mutate(
            { id: a.id },
            {
                onSuccess: async (l) => {
                    await Clipboard.setStringAsync(l.url);
                    toast.show(
                        t('library.linkCopied', {
                            when: formatWhen(l.expires_at, intl),
                        }),
                        'success',
                    );
                    void Share.share({ message: l.url }).catch(() => undefined);
                },
                onError: (err) => toast.show(errorMessage(t, err), 'error'),
            },
        );

    const header = (
        <View style={{ marginHorizontal: -pad }}>
            <ChipBar label={t('library.filters')}>
                <FilterChip
                    icon={LayoutGrid}
                    label={t('library.kinds.all')}
                    selected={!filter.kind}
                    onPress={() => set({ kind: undefined })}
                />
                {KINDS.map((k) => (
                    <FilterChip
                        key={k}
                        testID={`library-kind-${k}`}
                        icon={KIND_ICON[k]}
                        label={t(`library.kinds.${k}`)}
                        selected={filter.kind === k}
                        onPress={() =>
                            set({ kind: filter.kind === k ? undefined : k })
                        }
                    />
                ))}
                {(['team', 'private'] as const).map((v) => (
                    <FilterChip
                        key={v}
                        testID={`library-visibility-${v}`}
                        icon={v === 'team' ? Users : Lock}
                        label={t(`library.visibility.${v}`)}
                        selected={filter.visibility === v}
                        onPress={() =>
                            set({
                                visibility:
                                    filter.visibility === v ? undefined : v,
                            })
                        }
                    />
                ))}
                {folders.length > 0 ? (
                    <MenuChip
                        testID="library-folder"
                        icon={Folder}
                        label={t('library.folderFilter')}
                        value={filter.folder ?? '-'}
                        options={[
                            { id: '-', title: t('library.allFolders') },
                            ...folders.map((f) => ({ id: f, title: f })),
                        ]}
                        onChange={(id) =>
                            set({ folder: id === '-' ? undefined : id })
                        }
                    />
                ) : null}
                {tags.length > 0 ? (
                    <MenuChip
                        testID="library-tag"
                        icon={Tag}
                        label={t('library.tagFilter')}
                        value={filter.tag ?? '-'}
                        options={[
                            { id: '-', title: t('library.allTags') },
                            ...tags.map((g) => ({ id: g, title: g })),
                        ]}
                        onChange={(id) =>
                            set({ tag: id === '-' ? undefined : id })
                        }
                    />
                ) : null}
            </ChipBar>
            <OfflineBanner />
        </View>
    );

    const refresh = useBrandRefresh({
        refreshing: list.isRefetching && !list.isFetchingNextPage,
        onRefresh: () => {
            void list.refetch();
            void summary.refetch();
        },
    });
    return (
        <View style={{ flex: 1 }} onLayout={onLayout} testID="library-grid">
            <FlashList
                data={assets}
                numColumns={cols}
                extraData={`${selectedId}|${tile}`}
                keyExtractor={(a) => a.id}
                ListHeaderComponent={
                    <View>
                        {refresh.indicator}
                        {header}
                    </View>
                }
                contentInsetAdjustmentBehavior="automatic"
                contentContainerStyle={{ paddingHorizontal: pad }}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                refreshControl={refresh.refreshControl}
                {...refresh.scrollProps}
                onEndReachedThreshold={0.5}
                onEndReached={() => {
                    if (list.hasNextPage && !list.isFetchingNextPage)
                        void list.fetchNextPage();
                }}
                ListEmptyComponent={
                    list.isError && assets.length === 0 ? (
                        <StateView
                            kind="error"
                            body={errorMessage(t, list.error)}
                            onRetry={() => void list.refetch()}
                        />
                    ) : list.isPending ? (
                        <StateView kind="loading" />
                    ) : filtered ? (
                        <StateView
                            kind="empty"
                            icon={SearchX}
                            title={t('library.emptyTitle')}
                        />
                    ) : (
                        <StateView
                            kind="empty"
                            icon={Images}
                            title={t('library.emptyTitle')}
                            body={t('library.emptyBody')}
                            action={
                                onUpload && {
                                    label: t('library.upload'),
                                    icon: Upload,
                                    onPress: onUpload,
                                }
                            }
                        />
                    )
                }
                ListFooterComponent={
                    list.isFetchingNextPage ? (
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.footnote,
                                {
                                    color: colors.textMuted,
                                    textAlign: 'center',
                                    padding: spacing.lg,
                                },
                            ]}
                        >
                            {t('states.loadMore')}
                        </Text>
                    ) : (
                        <View style={{ height: bottom }} />
                    )
                }
                renderItem={({ item, index }) => {
                    const sel = item.id === selectedId;
                    const col = index % cols;
                    const menu: MenuItem[] = [
                        {
                            id: 'open',
                            title: t('common.open'),
                            icon: 'photo',
                        },
                        {
                            id: 'link',
                            title: t('library.link'),
                            icon: 'link',
                        },
                    ];
                    return (
                        <View
                            style={{
                                // Spread the gap so every tile keeps its size.
                                paddingLeft: (col * gap) / cols,
                                paddingRight: ((cols - 1 - col) * gap) / cols,
                                paddingBottom: gap,
                            }}
                        >
                            <ContextMenu
                                items={menu}
                                title={item.name}
                                onSelect={(id) =>
                                    id === 'link'
                                        ? shareLink(item)
                                        : onSelect(item)
                                }
                            >
                                {({ onLongPress }) => (
                                    <Pressable
                                        testID={`library-asset-${item.id}`}
                                        role="button"
                                        accessibilityLabel={[
                                            item.name,
                                            t(`library.kindOne.${item.kind}`),
                                            tileBadge(item),
                                            t(
                                                `library.visibility.${item.visibility}`,
                                            ),
                                        ]
                                            .filter(Boolean)
                                            .join(', ')}
                                        accessibilityState={{ selected: sel }}
                                        onPress={() => onSelect(item)}
                                        onLongPress={onLongPress}
                                        delayLongPress={350}
                                        style={({ pressed }) => ({
                                            width: tile,
                                            gap: 4,
                                            opacity: pressed ? 0.75 : 1,
                                        })}
                                    >
                                        <View
                                            style={{
                                                borderRadius: 12,
                                                borderWidth: 2,
                                                borderColor: sel
                                                    ? colors.primary
                                                    : 'transparent',
                                                overflow: 'hidden',
                                            }}
                                        >
                                            <AssetThumb
                                                asset={item}
                                                size={tile - 4}
                                            />
                                            {item.visibility === 'private' ? (
                                                <View
                                                    style={{
                                                        position: 'absolute',
                                                        top: 6,
                                                        right: 6,
                                                        borderRadius: 10,
                                                        backgroundColor:
                                                            colors.surface,
                                                        padding: 4,
                                                    }}
                                                >
                                                    <Lock
                                                        color={colors.textMuted}
                                                        size={12}
                                                    />
                                                </View>
                                            ) : null}
                                            {tileBadge(item) ? (
                                                <View
                                                    style={{
                                                        position: 'absolute',
                                                        left: 6,
                                                        bottom: 6,
                                                        flexDirection: 'row',
                                                        alignItems: 'center',
                                                        gap: 3,
                                                        borderRadius: 6,
                                                        paddingHorizontal: 5,
                                                        paddingVertical: 2,
                                                        backgroundColor:
                                                            'rgba(0,0,0,0.55)',
                                                    }}
                                                >
                                                    {item.kind === 'video' ? (
                                                        <Play
                                                            color="#FFFFFF"
                                                            fill="#FFFFFF"
                                                            size={9}
                                                        />
                                                    ) : null}
                                                    <Text
                                                        maxFontSizeMultiplier={
                                                            1.2
                                                        }
                                                        style={[
                                                            systemType.caption2,
                                                            {
                                                                color: '#FFFFFF',
                                                                fontVariant: [
                                                                    'tabular-nums',
                                                                ],
                                                            },
                                                        ]}
                                                    >
                                                        {tileBadge(item)}
                                                    </Text>
                                                </View>
                                            ) : null}
                                        </View>
                                        <Text
                                            numberOfLines={1}
                                            maxFontSizeMultiplier={
                                                MAX_FONT_SCALE
                                            }
                                            style={[
                                                systemType.caption,
                                                {
                                                    color: sel
                                                        ? colors.primary
                                                        : colors.textMuted,
                                                    fontWeight: sel
                                                        ? '600'
                                                        : '400',
                                                    paddingHorizontal: 2,
                                                },
                                            ]}
                                        >
                                            {item.name}
                                        </Text>
                                    </Pressable>
                                )}
                            </ContextMenu>
                        </View>
                    );
                }}
            />
        </View>
    );
}
