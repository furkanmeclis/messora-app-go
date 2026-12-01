import { Image } from 'expo-image';
import {
    FileText,
    Film,
    Images,
    Music,
    type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    Text,
    View,
} from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi, useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useDebounced } from '@/features/contacts/parts';
import { useAuthHeaders } from '@/features/inbox/media';
import { useT } from '@/i18n/i18n';
import {
    ChipBar,
    FilterChip,
    MAX_FONT_SCALE,
    NativeSheet,
    SheetButton,
    SheetField,
    StateView,
    systemType,
    useToast,
} from '@/ui/kit';

import {
    assetContentUrl,
    kindOfMime,
    useLibraryAssets,
    useUploadAsset,
    type MediaAsset,
    type MediaKind,
} from './api';
import { pickLocalFile, type FileSource } from './pick-file';

const KIND_ICON: Record<MediaKind, LucideIcon> = {
    image: Images,
    video: Film,
    document: FileText,
    audio: Music,
};

/** A file's preview tile (thumbnail for images and videos, else an icon). */
export function AssetThumb({
    asset,
    size,
}: {
    asset: MediaAsset;
    size: number;
}) {
    const { ws } = useApi();
    const headers = useAuthHeaders(ws);
    const { colors } = useTheme();
    const Icon = KIND_ICON[asset.kind];
    return (
        <View
            style={{
                width: size,
                height: size,
                borderRadius: 10,
                overflow: 'hidden',
                backgroundColor: colors.surfaceSunken,
                alignItems: 'center',
                justifyContent: 'center',
            }}
        >
            {asset.has_thumbnail && headers ? (
                <Image
                    source={{
                        uri: assetContentUrl(ws, asset.id, { thumbnail: true }),
                        headers,
                    }}
                    style={{ width: size, height: size }}
                    contentFit="cover"
                    accessibilityIgnoresInvertColors
                />
            ) : (
                <Icon color={colors.textMuted} size={Math.min(32, size / 3)} />
            )}
        </View>
    );
}

/** Columns of the picker's grid for the sheet's width. */
function pickerColumns(width: number): number {
    return width >= 720 ? 6 : width >= 480 ? 4 : 3;
}

/**
 * Picks a file of the media library, or adds a new one (camera, photos,
 * files) and picks it. Used everywhere media is chosen: the inbox's
 * composer and template sender, campaign and template headers, offers.
 *
 * A full-height native sheet (SwiftUI sheet / Material 3 bottom sheet)
 * with React Native content only (no gesture-handler), so it can be
 * presented from a screen or from inside another native sheet.
 */
export function LibraryPicker({
    visible,
    onClose,
    onPick,
    kinds,
    title,
}: {
    visible: boolean;
    onClose: () => void;
    onPick: (asset: MediaAsset) => void;
    /** The kinds that fit (a template header takes one kind). */
    kinds?: readonly MediaKind[];
    title?: string;
}) {
    const t = useT();
    const toast = useToast();
    const can = useCan();
    const { colors, spacing } = useTheme();
    const [search, setSearch] = useState('');
    const q = useDebounced(search.trim(), 300);
    const [width, setWidth] = useState(0);
    const allowed = kinds ?? (['image', 'video', 'document'] as const);
    const [kind, setKind] = useState<MediaKind | undefined>(
        allowed.length === 1 ? allowed[0] : undefined,
    );
    const list = useLibraryAssets({ q, kind }, visible);
    const upload = useUploadAsset();
    const assets = (list.data?.pages.flatMap((p) => p.data) ?? []).filter((a) =>
        allowed.includes(a.kind),
    );
    const gap = spacing.sm;
    const inner = Math.max(0, width - spacing.lg * 2);
    const cols = pickerColumns(width || 390);
    const tile = inner ? Math.floor((inner - gap * (cols - 1)) / cols) : 96;
    const media = allowed.some((k) => k === 'image' || k === 'video');

    const add = async (source: FileSource) => {
        const res = await pickLocalFile(source, {
            images: allowed.includes('image'),
            videos: allowed.includes('video'),
        });
        if (res.kind === 'denied') {
            toast.show(t('library.permissionCamera'), 'error');
            return;
        }
        if (res.kind !== 'file') return;
        if (!allowed.includes(kindOfMime(res.file.mimeType))) {
            toast.show(t('library.wrongKind'), 'error');
            return;
        }
        upload.mutate(
            { file: res.file },
            {
                onSuccess: (asset) => {
                    onPick(asset);
                    onClose();
                },
                onError: (err) => toast.show(errorMessage(t, err), 'error'),
            },
        );
    };

    return (
        <NativeSheet
            visible={visible}
            onClose={onClose}
            size="full"
            title={title ?? t('library.pickTitle')}
            testID="library-picker-sheet"
        >
            <ScrollView
                testID="library-picker"
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                onLayout={(e) =>
                    setWidth(Math.round(e.nativeEvent.layout.width))
                }
                contentContainerStyle={{ paddingBottom: spacing.xxl }}
            >
                <View style={{ paddingHorizontal: spacing.lg }}>
                    <SheetField
                        testID="library-picker-search"
                        label={t('common.search')}
                        value={search}
                        onChangeText={setSearch}
                        placeholder={t('library.searchPlaceholder')}
                        autoCapitalize="none"
                        autoCorrect={false}
                        returnKeyType="search"
                    />
                </View>
                {allowed.length > 1 ? (
                    <ChipBar label={t('library.filters')}>
                        <FilterChip
                            label={t('library.kinds.all')}
                            selected={!kind}
                            onPress={() => setKind(undefined)}
                        />
                        {allowed.map((k) => (
                            <FilterChip
                                key={k}
                                testID={`library-picker-kind-${k}`}
                                label={t(`library.kinds.${k}`)}
                                selected={kind === k}
                                onPress={() => setKind(k)}
                            />
                        ))}
                    </ChipBar>
                ) : null}
                {can('library.upload') ? (
                    <ChipBar label={t('library.uploadFrom')}>
                        {media ? (
                            <>
                                <FilterChip
                                    testID="library-picker-camera"
                                    label={`+ ${t('library.fromCamera')}`}
                                    onPress={() =>
                                        upload.isPending
                                            ? undefined
                                            : void add('camera')
                                    }
                                />
                                <FilterChip
                                    testID="library-picker-photos"
                                    label={`+ ${t('library.fromPhotos')}`}
                                    onPress={() =>
                                        upload.isPending
                                            ? undefined
                                            : void add('photos')
                                    }
                                />
                            </>
                        ) : null}
                        <FilterChip
                            testID="library-picker-files"
                            label={`+ ${t('library.fromFiles')}`}
                            onPress={() =>
                                upload.isPending ? undefined : void add('files')
                            }
                        />
                    </ChipBar>
                ) : null}
                {upload.isPending ? (
                    <View
                        accessibilityLiveRegion="polite"
                        style={{
                            flexDirection: 'row',
                            gap: spacing.sm,
                            alignItems: 'center',
                            paddingHorizontal: spacing.lg,
                            paddingBottom: spacing.sm,
                        }}
                    >
                        <ActivityIndicator color={colors.primary} />
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.subhead,
                                { color: colors.textMuted },
                            ]}
                        >
                            {t('library.uploading')}
                        </Text>
                    </View>
                ) : null}
                {list.isPending ? (
                    <ActivityIndicator
                        color={colors.primary}
                        style={{ margin: spacing.xl }}
                    />
                ) : assets.length === 0 ? (
                    <StateView
                        kind="empty"
                        icon={Images}
                        title={t('library.emptyTitle')}
                        body={t('library.emptyPickerBody')}
                    />
                ) : (
                    <View
                        style={{
                            flexDirection: 'row',
                            flexWrap: 'wrap',
                            gap,
                            paddingHorizontal: spacing.lg,
                            paddingTop: spacing.xs,
                        }}
                    >
                        {assets.map((a) => (
                            <Pressable
                                key={a.id}
                                testID={`library-pick-${a.id}`}
                                role="button"
                                accessibilityLabel={`${a.name}, ${t(`library.kinds.${a.kind}`)}`}
                                onPress={() => {
                                    onPick(a);
                                    onClose();
                                }}
                                style={({ pressed }) => ({
                                    width: tile,
                                    gap: 4,
                                    opacity: pressed ? 0.7 : 1,
                                })}
                            >
                                <AssetThumb asset={a} size={tile} />
                                <Text
                                    numberOfLines={1}
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.caption,
                                        { color: colors.textMuted },
                                    ]}
                                >
                                    {a.name}
                                </Text>
                            </Pressable>
                        ))}
                    </View>
                )}
                {list.hasNextPage ? (
                    <SheetButton
                        plain
                        label={t('library.loadMore')}
                        loading={list.isFetchingNextPage}
                        onPress={() => void list.fetchNextPage()}
                        style={{ marginTop: spacing.md }}
                    />
                ) : null}
            </ScrollView>
        </NativeSheet>
    );
}
