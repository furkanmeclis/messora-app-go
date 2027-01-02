import { Image } from 'expo-image';
import {
    Camera,
    ChevronDown,
    FileText,
    FileUp,
    Film,
    ImagePlus,
    Images,
    LayoutGrid,
    Music,
    RotateCw,
    Search,
    Users,
    X,
    type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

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
    TextField,
    StateView,
    systemType,
    useToast,
} from '@/ui/kit';

import {
    assetContentUrl,
    kindOfMime,
    UploadCancelled,
    useLibrary,
    useLibraryAssets,
    useUploadAsset,
    type LocalFile,
    type MediaAsset,
    type MediaKind,
} from './api';
import { limitText } from './limit-text';
import { uploadPercent, whatsappProblem } from './limits';
import { pickLocalFile, type FileSource } from './pick-file';

export const KIND_ICON: Record<MediaKind, LucideIcon> = {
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
    const [problem, setProblem] = useState<string | null>(null);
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
    const toast = useToast();
    const summary = useLibrary();
    // "Share with the team" is chosen before the file (it uploads as soon
    // as it is picked); untouched, the workspace setting decides.
    const [share, setShare] = useState<boolean | null>(null);
    const shared = share ?? summary.data?.settings?.share_by_default ?? true;
    const [percent, setPercent] = useState<number | null>(null);
    const [failed, setFailed] = useState<LocalFile | null>(null);
    const abort = useRef<AbortController | null>(null);
    useEffect(() => () => abort.current?.abort(), []);
    const assets = (list.data?.pages.flatMap((p) => p.data) ?? []).filter((a) =>
        allowed.includes(a.kind),
    );
    const gap = spacing.sm;
    const inner = Math.max(0, width - spacing.lg * 2);
    const cols = pickerColumns(width || 390);
    const tile = inner ? Math.floor((inner - gap * (cols - 1)) / cols) : 96;
    const media = allowed.some((k) => k === 'image' || k === 'video');

    const kindFor = (k: MediaKind): MediaKind =>
        allowed.includes(k) ? k : (allowed[0] ?? k);

    /** Uploads a picked file at once, like the library's own upload. */
    const send = (file: LocalFile) => {
        setProblem(null);
        setFailed(null);
        abort.current?.abort();
        const ctl = new AbortController();
        abort.current = ctl;
        setPercent(0);
        upload.mutate(
            {
                file,
                visibility: shared ? 'team' : 'private',
                signal: ctl.signal,
                onProgress: (sent, total) =>
                    setPercent(uploadPercent(sent, total)),
            },
            {
                onSuccess: (asset) => {
                    setPercent(null);
                    if (asset.deduplicated)
                        toast.show(
                            t('library.deduplicated', { name: asset.name }),
                        );
                    const p = whatsappProblem(asset, kindFor(asset.kind));
                    if (p) {
                        setProblem(limitText(t, p));
                        return;
                    }
                    onPick(asset);
                    onClose();
                },
                onError: (err) => {
                    setPercent(null);
                    if (err instanceof UploadCancelled) {
                        toast.show(t('library.uploadCancelled'));
                        return;
                    }
                    setProblem(errorMessage(t, err));
                    setFailed(file);
                },
            },
        );
    };

    const add = async (source: FileSource) => {
        setProblem(null);
        setFailed(null);
        const res = await pickLocalFile(source, {
            images: allowed.includes('image'),
            videos: allowed.includes('video'),
        });
        if (res.kind === 'denied') {
            setProblem(t('library.permissionCamera'));
            return;
        }
        if (res.kind !== 'file') return;
        const kind = kindOfMime(res.file.mimeType);
        if (!allowed.includes(kind)) {
            setProblem(t('library.wrongKind'));
            return;
        }
        if (
            kind === 'image' &&
            res.file.mimeType.toLowerCase() === 'image/gif'
        ) {
            setProblem(limitText(t, { code: 'gif' }));
            return;
        }
        send(res.file);
    };

    return (
        <NativeSheet
            visible={visible}
            onClose={onClose}
            size="full"
            icon={Images}
            title={title ?? t('library.pickTitle')}
            testID="library-picker-sheet"
            padded={false}
            error={problem}
        >
            <View
                testID="library-picker"
                onLayout={(e) =>
                    setWidth(Math.round(e.nativeEvent.layout.width))
                }
            >
                <View style={{ paddingHorizontal: spacing.lg }}>
                    <TextField
                        testID="library-picker-search"
                        label={t('common.search')}
                        icon={Search}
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
                            icon={LayoutGrid}
                            label={t('library.kinds.all')}
                            selected={!kind}
                            onPress={() => setKind(undefined)}
                        />
                        {allowed.map((k) => (
                            <FilterChip
                                key={k}
                                testID={`library-picker-kind-${k}`}
                                icon={KIND_ICON[k]}
                                label={t(`library.kinds.${k}`)}
                                selected={kind === k}
                                onPress={() => setKind(k)}
                            />
                        ))}
                    </ChipBar>
                ) : null}
                {can('library.upload') ? (
                    <ChipBar label={t('library.uploadFrom')}>
                        <FilterChip
                            testID="library-picker-share"
                            icon={Users}
                            label={t('library.shareWithTeam')}
                            selected={shared}
                            onPress={() =>
                                upload.isPending ? undefined : setShare(!shared)
                            }
                        />
                        {media ? (
                            <>
                                <FilterChip
                                    testID="library-picker-camera"
                                    icon={Camera}
                                    label={t('library.fromCamera')}
                                    onPress={() =>
                                        upload.isPending
                                            ? undefined
                                            : void add('camera')
                                    }
                                />
                                <FilterChip
                                    testID="library-picker-photos"
                                    icon={ImagePlus}
                                    label={t('library.fromPhotos')}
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
                            icon={FileUp}
                            label={t('library.fromFiles')}
                            onPress={() =>
                                upload.isPending ? undefined : void add('files')
                            }
                        />
                    </ChipBar>
                ) : null}
                {upload.isPending ? (
                    <View
                        testID="library-picker-progress"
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
                                { color: colors.textMuted, flex: 1 },
                            ]}
                        >
                            {percent
                                ? t('library.uploadingPercent', { percent })
                                : t('library.uploading')}
                        </Text>
                        <SheetButton
                            plain
                            size="compact"
                            icon={X}
                            testID="library-picker-cancel"
                            label={t('library.cancelUpload')}
                            onPress={() => abort.current?.abort()}
                        />
                    </View>
                ) : failed ? (
                    <SheetButton
                        plain
                        testID="library-picker-retry"
                        icon={RotateCw}
                        label={t('library.retryUpload')}
                        onPress={() => send(failed)}
                        style={{ marginBottom: spacing.sm }}
                    />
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
                        icon={ChevronDown}
                        label={t('library.loadMore')}
                        loading={list.isFetchingNextPage}
                        onPress={() => void list.fetchNextPage()}
                        style={{ marginTop: spacing.md }}
                    />
                ) : null}
            </View>
        </NativeSheet>
    );
}
