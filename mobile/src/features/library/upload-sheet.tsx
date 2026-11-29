import { Camera, Images, Upload } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import {
    Banner,
    Button,
    Sheet,
    SwitchRow,
    Text,
    TextField,
    useToast,
} from '@/ui';

import {
    parseTags,
    useLibrary,
    useUploadAsset,
    type LocalFile,
    type MediaAsset,
} from './api';
import { pickLocalFile, type FileSource } from './pick-file';

/** The upload form; mounted while the sheet is open, so it starts empty. */
function UploadForm({
    shareDefault,
    visible,
    onClose,
    onUploaded,
}: {
    shareDefault?: boolean;
    visible: boolean;
    onClose: () => void;
    onUploaded?: (asset: MediaAsset) => void;
}) {
    const t = useT();
    const toast = useToast();
    const { spacing } = useTheme();
    const upload = useUploadAsset();
    const [file, setFile] = useState<LocalFile | null>(null);
    const [shared, setShared] = useState(shareDefault ?? true);
    const [folder, setFolder] = useState('');
    const [tags, setTags] = useState('');
    const [error, setError] = useState<string | null>(null);

    const pick = async (source: FileSource) => {
        const res = await pickLocalFile(source);
        if (res.kind === 'denied')
            toast.show(t('library.permissionCamera'), 'error');
        if (res.kind === 'file') {
            setFile(res.file);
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

    return (
        <Sheet visible={visible} onClose={onClose} title={t('library.upload')}>
            <View testID="library-upload" style={{ gap: spacing.md }}>
                <View
                    style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        gap: spacing.sm,
                    }}
                >
                    <Button
                        variant="secondary"
                        icon={Camera}
                        label={t('library.fromCamera')}
                        onPress={() => void pick('camera')}
                        testID="upload-camera"
                    />
                    <Button
                        variant="secondary"
                        icon={Images}
                        label={t('library.fromPhotos')}
                        onPress={() => void pick('photos')}
                        testID="upload-photos"
                    />
                    <Button
                        variant="secondary"
                        icon={Upload}
                        label={t('library.fromFiles')}
                        onPress={() => void pick('files')}
                        testID="upload-files"
                    />
                </View>
                <Text color={file ? 'text' : 'textMuted'} numberOfLines={2}>
                    {file
                        ? t('library.chosen', { name: file.filename })
                        : t('library.chooseFile')}
                </Text>
                <SwitchRow
                    title={t('library.shareWithTeam')}
                    subtitle={t('library.shareHint')}
                    value={shared}
                    onValueChange={setShared}
                    testID="upload-shared"
                />
                <TextField
                    label={t('library.folder')}
                    value={folder}
                    onChangeText={setFolder}
                    maxLength={120}
                    placeholder={t('common.optional')}
                />
                <TextField
                    label={t('library.tags')}
                    hint={t('library.tagsHint')}
                    value={tags}
                    onChangeText={setTags}
                    placeholder={t('common.optional')}
                />
                {error ? (
                    <Banner
                        tone="danger"
                        title={t('library.uploadFailed')}
                        body={error}
                    />
                ) : null}
                <Button
                    testID="upload-send"
                    label={t('library.upload')}
                    icon={Upload}
                    onPress={send}
                    disabled={!file}
                    loading={upload.isPending}
                    block
                />
            </View>
        </Sheet>
    );
}

/**
 * Adds a file to the library: pick it from the camera, photos or files,
 * choose whether the team sees it, a folder and tags, then upload.
 */
export function UploadSheet(props: {
    visible: boolean;
    onClose: () => void;
    onUploaded?: (asset: MediaAsset) => void;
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
