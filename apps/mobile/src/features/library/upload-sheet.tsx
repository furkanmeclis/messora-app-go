import {
    Camera,
    FileCheck,
    FileUp,
    Folder,
    Images,
    Plus,
    Tags,
    Upload,
    Users,
} from 'lucide-react-native';
import { useState } from 'react';
import { Switch } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import {
    FieldFrame,
    NativeSheet,
    SheetRow,
    SheetSection,
    TextField,
    useFormErrors,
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
    const { colors } = useTheme();
    const errors = useFormErrors<'file'>();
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
            errors.clear();
        }
    };
    const send = () => {
        errors.check({ file: !file && t('library.chooseFile') });
        if (!file) return;
        setError(null);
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
        <NativeSheet
            testID="library-upload"
            visible={visible}
            onClose={onClose}
            size="full"
            icon={Upload}
            title={t('library.upload')}
            error={error ? `${t('library.uploadFailed')}. ${error}` : null}
            action={{
                testID: 'upload-send',
                icon: Plus,
                label: t('common.add'),
                onPress: send,
                loading: upload.isPending,
            }}
        >
            <FieldFrame
                label={t('library.file')}
                error={errors.errors.file}
                errorTestID="upload-file-error"
            >
                <SheetSection>
                    {file ? (
                        <SheetRow
                            icon={FileCheck}
                            title={t('library.chosen', { name: file.filename })}
                        />
                    ) : null}
                    <SheetRow
                        testID="upload-camera"
                        icon={Camera}
                        title={t('library.fromCamera')}
                        onPress={() => void pick('camera')}
                    />
                    <SheetRow
                        testID="upload-photos"
                        icon={Images}
                        title={t('library.fromPhotos')}
                        onPress={() => void pick('photos')}
                    />
                    <SheetRow
                        testID="upload-files"
                        icon={FileUp}
                        title={t('library.fromFiles')}
                        onPress={() => void pick('files')}
                    />
                </SheetSection>
            </FieldFrame>
            <SheetSection>
                <SheetRow
                    icon={Users}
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
            </SheetSection>
            <TextField
                label={t('library.folder')}
                optional
                icon={Folder}
                value={folder}
                onChangeText={setFolder}
                maxLength={120}
            />
            <TextField
                label={t('library.tags')}
                optional
                icon={Tags}
                hint={t('library.tagsHint')}
                value={tags}
                onChangeText={setTags}
            />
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
