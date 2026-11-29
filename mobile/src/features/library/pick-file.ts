import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Linking } from 'react-native';

import type { LocalFile } from './api';

export type FileSource = 'camera' | 'photos' | 'files';

export type PickOutcome =
    | { kind: 'file'; file: LocalFile }
    | { kind: 'cancelled' }
    | { kind: 'denied' };

function extOf(mime: string): string {
    const sub = mime.split('/')[1] ?? 'bin';
    return sub === 'jpeg' ? 'jpg' : sub.split(';')[0]!;
}

/**
 * Asks the camera, the photo library or the file picker for one file.
 * The camera needs a permission; a refusal that cannot be asked again opens
 * the system settings.
 */
export async function pickLocalFile(
    source: FileSource,
    opts: { images?: boolean; videos?: boolean } = {
        images: true,
        videos: true,
    },
): Promise<PickOutcome> {
    const mediaTypes: ImagePicker.MediaType[] = [];
    if (opts.images !== false) mediaTypes.push('images');
    if (opts.videos !== false) mediaTypes.push('videos');
    if (source === 'files') {
        const res = await DocumentPicker.getDocumentAsync({
            copyToCacheDirectory: true,
            multiple: false,
        });
        const a = res.canceled ? undefined : res.assets[0];
        if (!a) return { kind: 'cancelled' };
        const mimeType = a.mimeType || 'application/octet-stream';
        return {
            kind: 'file',
            file: {
                uri: a.uri,
                filename: a.name || `file.${extOf(mimeType)}`,
                mimeType,
            },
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
              });
    const a = res.canceled ? undefined : res.assets[0];
    if (!a) return { kind: 'cancelled' };
    const mimeType =
        a.mimeType || (a.type === 'video' ? 'video/mp4' : 'image/jpeg');
    return {
        kind: 'file',
        file: {
            uri: a.uri,
            filename:
                a.fileName || `${source}-${Date.now()}.${extOf(mimeType)}`,
            mimeType,
            width: a.width || undefined,
            height: a.height || undefined,
            durationMs: a.duration ?? undefined,
        },
    };
}
