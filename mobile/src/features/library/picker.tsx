import { Image } from 'expo-image';
import {
    Camera,
    FileText,
    Film,
    Images,
    Music,
    Upload,
    type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi, useCan } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { useAuthHeaders } from '@/features/inbox/media';
import { useT } from '@/i18n/i18n';
import {
    Button,
    Chip,
    ChipRow,
    EmptyState,
    PressableScale,
    Sheet,
    Text,
    TextField,
    useToast,
} from '@/ui';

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
    const { colors, radius } = useTheme();
    const Icon = KIND_ICON[asset.kind];
    return (
        <View
            style={{
                width: size,
                height: size,
                borderRadius: radius.lg,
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

/**
 * Picks a file of the media library, or adds a new one (camera, photos,
 * files) and picks it. Used everywhere media is chosen: the inbox, campaign
 * and template headers, offers.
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
    const { width } = useLayout();
    const { spacing } = useTheme();
    const [q, setQ] = useState('');
    const allowed = kinds ?? (['image', 'video', 'document'] as const);
    const [kind, setKind] = useState<MediaKind | undefined>(
        allowed.length === 1 ? allowed[0] : undefined,
    );
    const list = useLibraryAssets({ q, kind }, visible);
    const upload = useUploadAsset();
    const assets = (list.data?.pages.flatMap((p) => p.data) ?? []).filter((a) =>
        allowed.includes(a.kind),
    );
    const cols = width >= 720 ? 5 : width >= 480 ? 4 : 3;
    const sheetWidth = Math.min(width, 640) - spacing.lg * 2;
    const tile = Math.floor((sheetWidth - spacing.sm * (cols - 1)) / cols);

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
        <Sheet
            visible={visible}
            onClose={onClose}
            title={title ?? t('library.pickTitle')}
        >
            <View testID="library-picker" style={{ gap: spacing.md }}>
                <TextField
                    label={t('common.search')}
                    value={q}
                    onChangeText={setQ}
                    placeholder={t('library.searchPlaceholder')}
                    testID="library-picker-search"
                />
                {allowed.length > 1 ? (
                    <ChipRow>
                        <Chip
                            label={t('library.kinds.all')}
                            selected={!kind}
                            onPress={() => setKind(undefined)}
                        />
                        {allowed.map((k) => (
                            <Chip
                                key={k}
                                label={t(`library.kinds.${k}`)}
                                icon={KIND_ICON[k]}
                                selected={kind === k}
                                onPress={() => setKind(k)}
                            />
                        ))}
                    </ChipRow>
                ) : null}
                {can('library.upload') ? (
                    <View
                        style={{
                            flexDirection: 'row',
                            gap: spacing.sm,
                            flexWrap: 'wrap',
                        }}
                    >
                        {allowed.some((k) => k === 'image' || k === 'video') ? (
                            <>
                                <Button
                                    variant="secondary"
                                    icon={Camera}
                                    label={t('library.fromCamera')}
                                    onPress={() => void add('camera')}
                                    disabled={upload.isPending}
                                    testID="library-picker-camera"
                                />
                                <Button
                                    variant="secondary"
                                    icon={Images}
                                    label={t('library.fromPhotos')}
                                    onPress={() => void add('photos')}
                                    disabled={upload.isPending}
                                />
                            </>
                        ) : null}
                        <Button
                            variant="secondary"
                            icon={Upload}
                            label={t('library.fromFiles')}
                            onPress={() => void add('files')}
                            disabled={upload.isPending}
                        />
                    </View>
                ) : null}
                {upload.isPending ? (
                    <View
                        style={{
                            flexDirection: 'row',
                            gap: spacing.sm,
                            alignItems: 'center',
                        }}
                    >
                        <ActivityIndicator />
                        <Text color="textMuted">{t('library.uploading')}</Text>
                    </View>
                ) : null}
                {list.isPending ? (
                    <ActivityIndicator style={{ margin: spacing.xl }} />
                ) : assets.length === 0 ? (
                    <EmptyState
                        icon={Images}
                        title={t('library.emptyTitle')}
                        body={t('library.emptyPickerBody')}
                    />
                ) : (
                    <View
                        style={{
                            flexDirection: 'row',
                            flexWrap: 'wrap',
                            gap: spacing.sm,
                        }}
                    >
                        {assets.map((a) => (
                            <PressableScale
                                key={a.id}
                                testID={`library-pick-${a.id}`}
                                role="button"
                                accessibilityLabel={`${a.name}, ${t(`library.kinds.${a.kind}`)}`}
                                onPress={() => {
                                    onPick(a);
                                    onClose();
                                }}
                                style={{ width: tile, gap: spacing.xxs }}
                            >
                                <AssetThumb asset={a} size={tile} />
                                <Text
                                    variant="caption"
                                    numberOfLines={1}
                                    color="textMuted"
                                >
                                    {a.name}
                                </Text>
                            </PressableScale>
                        ))}
                    </View>
                )}
                {list.hasNextPage ? (
                    <Button
                        variant="ghost"
                        label={t('library.loadMore')}
                        loading={list.isFetchingNextPage}
                        onPress={() => void list.fetchNextPage()}
                    />
                ) : null}
            </View>
        </Sheet>
    );
}
