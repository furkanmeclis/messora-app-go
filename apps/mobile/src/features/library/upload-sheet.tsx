import { Camera, FileUp, Images } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import {
    MAX_FONT_SCALE,
    NativeSheet,
    SheetButton,
    SheetField,
    SheetRow,
    systemType,
    useToast,
} from '@/ui/kit';

import {
    parseTags,
    useLibrary,
    useUploadAsset,
    type LocalFile,
    type MediaAsset,
} from './api';
import { pickLocalFile, type FileSource } from './pick-file';

/** Picks a file from a source; toasts when the camera is not allowed. */
export function usePickFile() {
    const t = useT();
    const toast = useToast();
    return async (source: FileSource): Promise<LocalFile | null> => {
        const res = await pickLocalFile(source);
        if (res.kind === 'denied')
            toast.show(t('library.permissionCamera'), 'error');
        return res.kind === 'file' ? res.file : null;
    };
}

/** The upload form; mounted while the sheet is open, so it starts empty. */
function UploadForm({
    shareDefault,
    initialFile,
    visible,
    onClose,
    onUploaded,
}: {
    shareDefault?: boolean;
    initialFile?: LocalFile | null;
    visible: boolean;
    onClose: () => void;
    onUploaded?: (asset: MediaAsset) => void;
}) {
    const t = useT();
    const toast = useToast();
    const pickFile = usePickFile();
    const { colors, spacing } = useTheme();
    const upload = useUploadAsset();
    const [file, setFile] = useState<LocalFile | null>(initialFile ?? null);
    const [shared, setShared] = useState(shareDefault ?? true);
    const [folder, setFolder] = useState('');
    const [tags, setTags] = useState('');
    const [error, setError] = useState<string | null>(null);

    const pick = async (source: FileSource) => {
        const f = await pickFile(source);
        if (f) {
            setFile(f);
            setError(null);
        }
    };
    const send = () => {
        if (!file) return;
        upload.mutate(
            {
                file,
                visibility: shared ? 'team' : 'private',
                folder: folder.trim() || undefined,
                tags: parseTags(tags),
            },
            {
                onSuccess: (asset) => {
                    toast.show(
                        asset.deduplicated
                            ? t('library.deduplicated', { name: asset.name })
                            : t('library.uploaded'),
                        'success',
                    );
                    onUploaded?.(asset);
                    onClose();
                },
                onError: (err) => setError(errorMessage(t, err)),
            },
        );
    };
    const icon = (I: typeof Camera) => <I color={colors.primary} size={20} />;

    return (
        <NativeSheet
            visible={visible}
            onClose={onClose}
            size="full"
            title={t('library.upload')}
        >
            <ScrollView
                testID="library-upload"
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: spacing.xxl }}
            >
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    numberOfLines={2}
                    style={[
                        systemType.body,
                        {
                            color: file ? colors.text : colors.textMuted,
                            paddingHorizontal: spacing.lg,
                            paddingVertical: spacing.sm,
                        },
                    ]}
                >
                    {file
                        ? t('library.chosen', { name: file.filename })
                        : t('library.chooseFile')}
                </Text>
                <SheetRow
                    testID="upload-camera"
                    title={t('library.fromCamera')}
                    leading={icon(Camera)}
                    onPress={() => void pick('camera')}
                />
                <SheetRow
                    testID="upload-photos"
                    title={t('library.fromPhotos')}
                    leading={icon(Images)}
                    onPress={() => void pick('photos')}
                />
                <SheetRow
                    testID="upload-files"
                    title={t('library.fromFiles')}
                    leading={icon(FileUp)}
                    onPress={() => void pick('files')}
                />
                <SheetRow
                    title={t('library.shareWithTeam')}
                    subtitle={t('library.shareHint')}
                    trailing={
                        <Switch
                            testID="upload-shared"
                            accessibilityLabel={t('library.shareWithTeam')}
                            value={shared}
                            onValueChange={setShared}
                            trackColor={{ true: colors.primary }}
                        />
                    }
                />
                <View
                    style={{
                        paddingHorizontal: spacing.lg,
                        gap: spacing.md,
                        paddingTop: spacing.sm,
                    }}
                >
                    <SheetField
                        label={t('library.folder')}
                        value={folder}
                        onChangeText={setFolder}
                        maxLength={120}
                        placeholder={t('common.optional')}
                    />
                    <SheetField
                        label={t('library.tags')}
                        hint={t('library.tagsHint')}
                        value={tags}
                        onChangeText={setTags}
                        placeholder={t('common.optional')}
                    />
                    {error ? (
                        <View accessible role="alert" style={{ gap: 2 }}>
                            <Text
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.bodyStrong,
                                    { color: colors.danger },
                                ]}
                            >
                                {t('library.uploadFailed')}
                            </Text>
                            <Text
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.subhead,
                                    { color: colors.danger },
                                ]}
                            >
                                {error}
                            </Text>
                        </View>
                    ) : null}
                    <SheetButton
                        testID="upload-send"
                        label={t('library.upload')}
                        onPress={send}
                        disabled={!file}
                        loading={upload.isPending}
                    />
                </View>
            </ScrollView>
        </NativeSheet>
    );
}

/**
 * Adds a file to the library: the file (picked before from the header's
 * menu, or here from the camera, photos or files), whether the team sees
 * it, a folder and tags, then upload.
 */
export function UploadSheet(props: {
    visible: boolean;
    onClose: () => void;
    onUploaded?: (asset: MediaAsset) => void;
    /** A file already picked from the header's menu. */
    initialFile?: LocalFile | null;
}) {
    const summary = useLibrary();
    if (!props.visible) return null;
    return (
        <UploadForm
            {...props}
            shareDefault={summary.data?.settings.share_by_default}
        />
    );
}
