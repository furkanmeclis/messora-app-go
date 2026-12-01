import { RNHostView } from '@expo/ui';
import * as Clipboard from 'expo-clipboard';
import {
    Bot,
    Check,
    FileText,
    Images,
    Link2,
    Megaphone,
    Tag,
    Trash2,
    type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Share, Text, View } from 'react-native';

import { ApiError } from '@/api/errors';
import { errorMessage } from '@/api/error-message';
import { useApi, useCan, useMe } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import {
    AudioMedia,
    DocumentMedia,
    formatBytes,
    ImageMedia,
    useAuthHeaders,
    VideoMedia,
} from '@/features/inbox/media';
import { formatWhen } from '@/features/notifications/center';
import { useI18n, useT } from '@/i18n/i18n';
import {
    Form,
    FormItem,
    FormSection,
    FormSwitch,
    FormTextField,
    MAX_FONT_SCALE,
    StateView,
    systemType,
    useToast,
} from '@/ui/kit';

import {
    assetContentUrl,
    parseTags,
    useAssetLink,
    useDeleteAsset,
    useLibraryAsset,
    useUpdateAsset,
    type MediaAssetDetail,
} from './api';

const USE_ICON: Record<string, LucideIcon> = {
    campaign: Megaphone,
    automation: Bot,
    offer: Tag,
    template: FileText,
};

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

/** One file: preview, sharing, details, where it is used, delete. */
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
    // A saved change remounts the form with the new values.
    return (
        <AssetBody
            key={`${q.data.name}|${q.data.folder}|${q.data.tags.join(',')}`}
            asset={q.data}
            onDeleted={onDeleted}
        />
    );
}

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
    const editable = canEditAsset(
        asset,
        me.data?.user.id,
        can('library.manage'),
    );
    const isOwner = me.data?.user.id === asset.owner_id;
    const [name, setName] = useState(asset.name);
    const [folder, setFolder] = useState(asset.folder);
    const [tags, setTags] = useState(asset.tags.join(', '));

    const dirty =
        name.trim() !== asset.name ||
        folder.trim() !== asset.folder ||
        parseTags(tags).join(',') !== asset.tags.join(',');
    const uri = assetContentUrl(ws, asset.id);
    // The form's inset rows leave about 40 dp on each side.
    const previewWidth = Math.min(
        480,
        (split ? width - listWidth : width) - spacing.lg * 2 - 40,
    );

    const save = () => {
        if (!name.trim()) return;
        update.mutate(
            {
                name: name.trim(),
                folder: folder.trim(),
                tags: parseTags(tags),
            },
            {
                onSuccess: () => toast.show(t('common.saved'), 'success'),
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
    const shareLink = () =>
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
                    void Share.share({ message: l.url }).catch(() => undefined);
                },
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

    const meta = [
        t(`library.kinds.${asset.kind}`),
        formatBytes(asset.size_bytes, intl),
        asset.width && asset.height ? `${asset.width}×${asset.height}` : '',
        t(`library.visibility.${asset.visibility}`),
        asset.owner_name ? t('library.owner', { name: asset.owner_name }) : '',
    ]
        .filter(Boolean)
        .join(' · ');
    const shareLocked =
        !editable ||
        update.isPending ||
        (asset.visibility === 'team' && !isOwner);

    return (
        <Form testID="asset-detail">
            <FormSection>
                <RNHostView matchContents>
                    <View style={{ gap: spacing.sm, paddingVertical: 8 }}>
                        {asset.kind === 'image' ? (
                            <ImageMedia
                                uri={uri}
                                ws={ws}
                                headers={headers}
                                label={asset.name}
                                width={previewWidth}
                            />
                        ) : asset.kind === 'video' ? (
                            <VideoMedia
                                uri={uri}
                                ws={ws}
                                headers={headers}
                                label={asset.name}
                            />
                        ) : asset.kind === 'audio' ? (
                            <AudioMedia uri={uri} ws={ws} headers={headers} />
                        ) : (
                            <DocumentMedia
                                uri={uri}
                                ws={ws}
                                headers={headers}
                                filename={asset.name}
                                mimeType={asset.mime_type}
                                size={asset.size_bytes}
                                intl={intl}
                            />
                        )}
                        <Text
                            role="heading"
                            selectable
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.headline,
                                { color: colors.text },
                            ]}
                        >
                            {asset.name}
                        </Text>
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.footnote,
                                { color: colors.textMuted },
                            ]}
                        >
                            {meta}
                        </Text>
                    </View>
                </RNHostView>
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
                <FormItem
                    testID="asset-link"
                    title={t('library.link')}
                    subtitle={t('library.linkHint')}
                    leading={<Link2 size={20} color={colors.primary} />}
                    onPress={link.isPending ? undefined : shareLink}
                />
            </FormSection>

            {editable ? (
                <FormSection title={t('library.details')}>
                    <FormTextField
                        testID="asset-name"
                        label={t('library.name')}
                        value={name}
                        onChangeText={setName}
                        maxLength={240}
                        error={name.trim() ? null : t('library.nameRequired')}
                    />
                    <FormTextField
                        testID="asset-folder"
                        label={t('library.folder')}
                        value={folder}
                        onChangeText={setFolder}
                        maxLength={120}
                        placeholder={t('common.optional')}
                    />
                    <FormTextField
                        testID="asset-tags"
                        label={t('library.tags')}
                        hint={t('library.tagsHint')}
                        value={tags}
                        onChangeText={setTags}
                        placeholder={t('common.optional')}
                    />
                    {dirty && name.trim() ? (
                        <FormItem
                            testID="asset-save"
                            title={t('common.save')}
                            leading={<Check size={20} color={colors.primary} />}
                            tone="accent"
                            onPress={update.isPending ? undefined : save}
                        />
                    ) : null}
                </FormSection>
            ) : null}

            <FormSection title={t('library.uses')}>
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
                                leading={
                                    <Icon size={20} color={colors.textMuted} />
                                }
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
                        leading={<Trash2 size={20} color={colors.danger} />}
                        tone="destructive"
                        onPress={del.isPending ? undefined : confirmDelete}
                    />
                </FormSection>
            ) : null}
        </Form>
    );
}
