import { RNHostView } from '@expo/ui';
import * as Clipboard from 'expo-clipboard';
import { useVideoPlayer, VideoView } from 'expo-video';
import {
    Bot,
    Copy,
    FileText,
    FolderOpen,
    Images,
    Megaphone,
    Music,
    PencilLine,
    Share as ShareIcon,
    Tag,
    Trash2,
    type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';

import { ApiError } from '@/api/errors';
import { errorMessage } from '@/api/error-message';
import { useApi, useCan, useMe } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import {
    AudioMedia,
    downloadAndShare,
    fileBadge,
    formatBytes,
    ImageMedia,
    useAuthHeaders,
    type Headers,
} from '@/features/inbox/media';
import { formatWhen } from '@/features/notifications/center';
import { useI18n, useT } from '@/i18n/i18n';
import {
    Form,
    FormItem,
    FormSection,
    FormSwitch,
    HeaderTextButton,
    MAX_FONT_SCALE,
    NativeButton,
    NativeSheet,
    SheetField,
    StateView,
    systemType,
    useToast,
} from '@/ui/kit';
import type { Workspace } from '@/workspace/workspaces';

import {
    assetContentUrl,
    parseTags,
    useAssetLink,
    useDeleteAsset,
    useLibraryAsset,
    useUpdateAsset,
    type MediaAssetDetail,
} from './api';
import { assetFacts, previewSize, shareFilename } from './detail-format';

const USE_ICON: Record<string, LucideIcon> = {
    campaign: Megaphone,
    automation: Bot,
    offer: Tag,
    template: FileText,
};

/** The tallest the preview grows on a phone. */
const PREVIEW_MAX_HEIGHT = 440;

/** Who may change a file: its owner, or library.manage for team files. */
export function canEditAsset(
    asset: { owner_id?: string | null; visibility: string },
    userId: string | undefined,
    canManage: boolean,
): boolean {
    if (userId && asset.owner_id === userId) return true;
    return canManage && asset.visibility === 'team';
}

export function NoAssetSelected() {
    const t = useT();
    return (
        <StateView kind="empty" icon={Images} title={t('library.selectFile')} />
    );
}

/**
 * One library file, laid out like the contact's screen: a large preview
 * (photos open full screen with pinch zoom, videos play inline with the
 * system controls, audio plays in place, documents open in the share
 * sheet), the name, then native sections: actions (share or save, copy a
 * link, rename, folder and tags), details, sharing with the team, where
 * it is used, and delete with a confirmation.
 */
export function AssetDetail({
    id,
    onDeleted,
}: {
    id: string;
    onDeleted?: () => void;
}) {
    const t = useT();
    const q = useLibraryAsset(id);
    if (q.isPending) return <StateView kind="loading" />;
    if (q.isError || !q.data)
        return (
            <StateView
                kind="error"
                body={errorMessage(t, q.error)}
                onRetry={() => void q.refetch()}
            />
        );
    return <AssetBody asset={q.data} onDeleted={onDeleted} />;
}

/** A video playing inline with the platform's controls. */
function InlineVideo({
    uri,
    headers,
    width,
    height,
    label,
}: {
    uri: string;
    headers: Headers;
    width: number;
    height: number;
    label: string;
}) {
    const player = useVideoPlayer({ uri, headers });
    return (
        <VideoView
            player={player}
            accessibilityLabel={label}
            style={{ width, height, borderRadius: 12, backgroundColor: '#000' }}
            contentFit="contain"
            nativeControls
            allowsPictureInPicture
            fullscreenOptions={{ enable: true }}
        />
    );
}

/** The large preview at the top, by kind. */
function Preview({
    asset,
    ws,
    headers,
    width,
    onOpen,
    opening,
}: {
    asset: MediaAssetDetail;
    ws: Workspace;
    headers?: Headers;
    width: number;
    onOpen: () => void;
    opening: boolean;
}) {
    const t = useT();
    const { colors, spacing } = useTheme();
    const uri = assetContentUrl(ws, asset.id);
    if (asset.kind === 'image') {
        const size = previewSize(asset, width, PREVIEW_MAX_HEIGHT);
        return (
            <View accessibilityHint={t('library.zoomHint')}>
                <ImageMedia
                    uri={uri}
                    ws={ws}
                    headers={headers}
                    label={asset.name}
                    width={size.width}
                    height={size.height}
                    radius={12}
                />
            </View>
        );
    }
    if (asset.kind === 'video') {
        const size = previewSize(
            asset.width && asset.height ? asset : { width: 16, height: 9 },
            width,
            PREVIEW_MAX_HEIGHT,
        );
        return headers ? (
            <InlineVideo
                uri={uri}
                headers={headers}
                width={size.width}
                height={size.height}
                label={asset.name}
            />
        ) : (
            <View
                style={{
                    ...size,
                    borderRadius: 12,
                    backgroundColor: colors.skeleton,
                }}
            />
        );
    }
    if (asset.kind === 'audio')
        return (
            <View style={{ alignItems: 'center', gap: spacing.md }}>
                <View
                    style={{
                        width: 96,
                        height: 96,
                        borderRadius: 24,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: colors.primarySoft,
                    }}
                >
                    <Music color={colors.primary} size={44} />
                </View>
                <AudioMedia
                    uri={uri}
                    ws={ws}
                    headers={headers}
                    seed={asset.id}
                />
            </View>
        );
    return (
        <View style={{ alignItems: 'center', gap: spacing.md }}>
            <View
                style={{
                    width: 84,
                    height: 104,
                    borderRadius: 12,
                    backgroundColor: colors.primary,
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    paddingBottom: 14,
                }}
            >
                <Text
                    maxFontSizeMultiplier={1}
                    style={{
                        color: colors.onPrimary,
                        fontSize: 17,
                        fontWeight: '700',
                    }}
                >
                    {fileBadge(asset.name, asset.mime_type)}
                </Text>
            </View>
            <NativeButton
                testID="asset-open"
                label={t('library.openFile')}
                variant="outlined"
                loading={opening}
                onPress={onOpen}
            />
        </View>
    );
}

type EditMode = 'name' | 'organize';

function AssetBody({
    asset,
    onDeleted,
}: {
    asset: MediaAssetDetail;
    onDeleted?: () => void;
}) {
    const t = useT();
    const { intl } = useI18n();
    const toast = useToast();
    const can = useCan();
    const me = useMe();
    const { ws } = useApi();
    const headers = useAuthHeaders(ws);
    const { colors, spacing } = useTheme();
    const { split, listWidth, width } = useLayout();
    const update = useUpdateAsset(asset.id);
    const del = useDeleteAsset();
    const link = useAssetLink();
    const [sharing, setSharing] = useState(false);
    const [edit, setEdit] = useState<EditMode | null>(null);
    const [name, setName] = useState(asset.name);
    const [folder, setFolder] = useState(asset.folder);
    const [tags, setTags] = useState(asset.tags.join(', '));
    const editable = canEditAsset(
        asset,
        me.data?.user.id,
        can('library.manage'),
    );
    const isOwner = me.data?.user.id === asset.owner_id;
    // The form's inset rows leave about 40 pt on each side.
    const previewWidth = Math.min(
        560,
        (split ? width - listWidth : width) - spacing.lg * 2 - 40,
    );
    const icon = (I: LucideIcon, color = colors.primary) => (
        <I size={20} color={color} />
    );

    const share = async () => {
        setSharing(true);
        try {
            await downloadAndShare({
                uri: assetContentUrl(ws, asset.id),
                ws,
                headers,
                filename: shareFilename(asset.name, asset.mime_type),
                mimeType: asset.mime_type,
            });
        } catch {
            toast.show(t('inbox.media.unavailable'), 'error');
        } finally {
            setSharing(false);
        }
    };
    const copyLink = () =>
        link.mutate(
            { id: asset.id },
            {
                onSuccess: async (l) => {
                    await Clipboard.setStringAsync(l.url);
                    toast.show(
                        t('library.linkCopied', {
                            when: formatWhen(l.expires_at, intl),
                        }),
                        'success',
                    );
                },
                onError: (err) => toast.show(errorMessage(t, err), 'error'),
            },
        );
    const openEdit = (mode: EditMode) => {
        setName(asset.name);
        setFolder(asset.folder);
        setTags(asset.tags.join(', '));
        setEdit(mode);
    };
    const save = () => {
        if (edit === 'name' && !name.trim()) return;
        update.mutate(
            edit === 'name'
                ? { name: name.trim() }
                : { folder: folder.trim(), tags: parseTags(tags) },
            {
                onSuccess: () => {
                    setEdit(null);
                    toast.show(t('common.saved'), 'success');
                },
                onError: (err) => toast.show(errorMessage(t, err), 'error'),
            },
        );
    };
    const setShared = (shared: boolean) =>
        update.mutate(
            { visibility: shared ? 'team' : 'private' },
            {
                onSuccess: () =>
                    toast.show(
                        shared
                            ? t('library.sharedToast')
                            : t('library.privateToast'),
                        'success',
                    ),
                onError: (err) => toast.show(errorMessage(t, err), 'error'),
            },
        );
    const remove = (force = false) =>
        del.mutate(
            { id: asset.id, force },
            {
                onSuccess: () => {
                    toast.show(t('library.deleted'), 'success');
                    onDeleted?.();
                },
                onError: (err) => {
                    if (
                        !force &&
                        err instanceof ApiError &&
                        err.code === 'ASSET_IN_USE'
                    ) {
                        Alert.alert(
                            t('library.inUseTitle'),
                            t('library.inUseBody'),
                            [
                                { text: t('common.cancel'), style: 'cancel' },
                                {
                                    text: t('library.deleteAnyway'),
                                    style: 'destructive',
                                    onPress: () => remove(true),
                                },
                            ],
                        );
                        return;
                    }
                    toast.show(errorMessage(t, err), 'error');
                },
            },
        );
    const confirmDelete = () =>
        Alert.alert(
            t('library.deleteConfirm', { name: asset.name }),
            t('library.deleteBody'),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('common.delete'),
                    style: 'destructive',
                    onPress: () => remove(false),
                },
            ],
        );

    const shareLocked =
        !editable ||
        update.isPending ||
        (asset.visibility === 'team' && !isOwner);
    const subtitle = [
        t(`library.kindOne.${asset.kind}`),
        formatBytes(asset.size_bytes, intl),
        t(`library.visibility.${asset.visibility}`),
    ]
        .filter(Boolean)
        .join(' · ');

    return (
        <View testID="asset-detail" style={{ flex: 1 }}>
            <Form>
                <FormSection>
                    <RNHostView matchContents={{ vertical: true }}>
                        <View
                            style={{
                                alignItems: 'center',
                                gap: 4,
                                paddingVertical: spacing.md,
                            }}
                        >
                            <Preview
                                asset={asset}
                                ws={ws}
                                headers={headers}
                                width={previewWidth}
                                onOpen={() => void share()}
                                opening={sharing}
                            />
                            <Text
                                role="heading"
                                selectable
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.title,
                                    {
                                        color: colors.text,
                                        textAlign: 'center',
                                        marginTop: spacing.sm,
                                    },
                                ]}
                            >
                                {asset.name}
                            </Text>
                            <Text
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.footnote,
                                    {
                                        color: colors.textMuted,
                                        textAlign: 'center',
                                    },
                                ]}
                            >
                                {subtitle}
                            </Text>
                        </View>
                    </RNHostView>
                </FormSection>

                <FormSection
                    title={t('library.actions')}
                    footer={t('library.shareFileHint')}
                >
                    <FormItem
                        testID="asset-share-file"
                        title={t('library.share')}
                        tone="accent"
                        leading={icon(ShareIcon)}
                        onPress={sharing ? undefined : () => void share()}
                    />
                    <FormItem
                        testID="asset-link"
                        title={t('library.copyLink')}
                        subtitle={t('library.linkHint')}
                        tone="accent"
                        leading={icon(Copy)}
                        onPress={link.isPending ? undefined : copyLink}
                    />
                    {editable ? (
                        <FormItem
                            testID="asset-rename"
                            title={t('library.rename')}
                            tone="accent"
                            leading={icon(PencilLine)}
                            onPress={() => openEdit('name')}
                        />
                    ) : null}
                    {editable ? (
                        <FormItem
                            testID="asset-organize"
                            title={t('library.organize')}
                            tone="accent"
                            leading={icon(FolderOpen)}
                            onPress={() => openEdit('organize')}
                        />
                    ) : null}
                </FormSection>

                <FormSection title={t('library.details')}>
                    {assetFacts(t, intl, asset).map((f) => (
                        <FormItem
                            key={f.key}
                            testID={`asset-fact-${f.key}`}
                            title={f.label}
                            trailing={f.value}
                        />
                    ))}
                </FormSection>

                <FormSection
                    title={t('library.sharing')}
                    footer={
                        asset.visibility === 'team' && !isOwner
                            ? t('library.onlyOwnerPrivate')
                            : t('library.shareHint')
                    }
                >
                    <FormSwitch
                        testID="asset-share"
                        label={t('library.shareWithTeam')}
                        value={asset.visibility === 'team'}
                        disabled={shareLocked}
                        onValueChange={setShared}
                    />
                </FormSection>

                <FormSection
                    title={t('library.uses')}
                    footer={
                        asset.use_count > 0
                            ? t('library.useCount', { count: asset.use_count })
                            : undefined
                    }
                >
                    {asset.uses.length === 0 ? (
                        <FormItem title={t('library.notUsed')} />
                    ) : (
                        asset.uses.map((u) => {
                            const Icon = USE_ICON[u.kind] ?? FileText;
                            return (
                                <FormItem
                                    key={`${u.kind}-${u.id}`}
                                    title={u.label}
                                    subtitle={[
                                        t(`library.useKinds.${u.kind}`),
                                        u.status,
                                        formatWhen(u.used_at, intl),
                                    ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    leading={icon(Icon, colors.textMuted)}
                                    trailing={
                                        u.active
                                            ? t('library.activeUse')
                                            : undefined
                                    }
                                />
                            );
                        })
                    )}
                </FormSection>

                {editable || can('library.manage') ? (
                    <FormSection>
                        <FormItem
                            testID="asset-delete"
                            title={t('common.delete')}
                            leading={icon(Trash2, colors.danger)}
                            tone="destructive"
                            onPress={del.isPending ? undefined : confirmDelete}
                        />
                    </FormSection>
                ) : null}
            </Form>

            <NativeSheet
                visible={edit !== null}
                onClose={() => setEdit(null)}
                title={
                    edit === 'organize'
                        ? t('library.organize')
                        : t('library.rename')
                }
                testID="asset-edit-sheet"
                headerRight={
                    <HeaderTextButton
                        testID="asset-save"
                        label={t('common.save')}
                        prominent
                        loading={update.isPending}
                        disabled={edit === 'name' && !name.trim()}
                        onPress={save}
                    />
                }
            >
                <ScrollView
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={{
                        padding: spacing.lg,
                        gap: spacing.md,
                    }}
                >
                    {edit === 'name' ? (
                        <SheetField
                            testID="asset-name"
                            label={t('library.name')}
                            value={name}
                            onChangeText={setName}
                            maxLength={240}
                            autoFocus
                            selectTextOnFocus
                            returnKeyType="done"
                            onSubmitEditing={save}
                            error={
                                name.trim() ? null : t('library.nameRequired')
                            }
                        />
                    ) : (
                        <>
                            <SheetField
                                testID="asset-folder"
                                label={t('library.folder')}
                                value={folder}
                                onChangeText={setFolder}
                                maxLength={120}
                                placeholder={t('common.optional')}
                            />
                            <SheetField
                                testID="asset-tags"
                                label={t('library.tags')}
                                hint={t('library.tagsHint')}
                                value={tags}
                                onChangeText={setTags}
                                placeholder={t('common.optional')}
                                autoCapitalize="none"
                            />
                        </>
                    )}
                </ScrollView>
            </NativeSheet>
        </View>
    );
}
