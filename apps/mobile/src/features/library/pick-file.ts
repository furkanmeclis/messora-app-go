import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Linking } from 'react-native';

import type { LocalFile } from './api';

export type FileSource = 'camera' | 'photos' | 'files';

type NoFile = { kind: 'cancelled' } | { kind: 'denied' };
export type PickOutcome = { kind: 'file'; file: LocalFile } | NoFile;
export type PickSeveralOutcome = { kind: 'files'; files: LocalFile[] } | NoFile;

type PickOptions = { images?: boolean; videos?: boolean };

function extOf(mime: string): string {
    const sub = mime.split('/')[1] ?? 'bin';
    return sub === 'jpeg' ? 'jpg' : sub.split(';')[0]!;
}

/** Asks the camera, the photo library or the file picker for one file. */
export async function pickLocalFile(
    source: FileSource,
    opts: PickOptions = {},
): Promise<PickOutcome> {
    const res = await pickLocalFiles(source, opts);
    return res.kind === 'files' ? { kind: 'file', file: res.files[0]! } : res;
}

/**
 * Asks for up to `limit` files (one unless told otherwise; the camera always
 * gives one). The camera needs a permission; a refusal that cannot be asked
 * again opens the system settings.
 */
export async function pickLocalFiles(
    source: FileSource,
    opts: PickOptions & {
        limit?: number;
        /** iOS hands photos out as JPEG instead of HEIC. */
        compatible?: boolean;
    } = {},
): Promise<PickSeveralOutcome> {
    const several = (opts.limit ?? 1) > 1;
    const mediaTypes: ImagePicker.MediaType[] = [];
    if (opts.images !== false) mediaTypes.push('images');
    if (opts.videos !== false) mediaTypes.push('videos');
    if (source === 'files') {
        const res = await DocumentPicker.getDocumentAsync({
            copyToCacheDirectory: true,
            multiple: several,
        });
        if (res.canceled || !res.assets.length) return { kind: 'cancelled' };
        return {
            kind: 'files',
            files: res.assets.map((a) => {
                const mimeType = a.mimeType || 'application/octet-stream';
                return {
                    uri: a.uri,
                    filename: a.name || `file.${extOf(mimeType)}`,
                    mimeType,
                    size: a.size ?? undefined,
                };
            }),
        };
    }
    if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
            if (!perm.canAskAgain) void Linking.openSettings();
            return { kind: 'denied' };
        }
    }
    const res =
        source === 'camera'
            ? await ImagePicker.launchCameraAsync({ mediaTypes, quality: 0.85 })
            : await ImagePicker.launchImageLibraryAsync({
                  mediaTypes,
                  quality: 0.85,
                  ...(several
                      ? {
                            allowsMultipleSelection: true,
                            selectionLimit: opts.limit,
                        }
                      : {}),
                  ...(opts.compatible
                      ? {
                            preferredAssetRepresentationMode:
                                ImagePicker
                                    .UIImagePickerPreferredAssetRepresentationMode
                                    .Compatible,
                        }
                      : {}),
              });
    if (res.canceled || !res.assets.length) return { kind: 'cancelled' };
    const now = Date.now();
    return {
        kind: 'files',
        files: res.assets.map((a, i) => {
            const mimeType =
                a.mimeType || (a.type === 'video' ? 'video/mp4' : 'image/jpeg');
            return {
                uri: a.uri,
                filename:
                    a.fileName || `${source}-${now + i}.${extOf(mimeType)}`,
                mimeType,
                width: a.width || undefined,
                height: a.height || undefined,
                durationMs: a.duration ?? undefined,
                size: a.fileSize ?? undefined,
            };
        }),
    };
}
