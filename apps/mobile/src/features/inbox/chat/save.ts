import { Asset, requestPermissionsAsync } from 'expo-media-library';
import { Alert, Linking, Platform } from 'react-native';

import type { ToastTone } from '@/ui/toast';
import type { MessageKey, Translate } from '@/i18n/translate';
import type { Workspace } from '@/workspace/workspaces';

import { downloadAndShare, downloadToCache, type Headers } from '../media';
import type { Saveable } from './save-logic';

/**
 * - `saved`: the photo or video is in the gallery.
 * - `shared`: the document went through the share sheet (which does not
 *   say whether the person kept it, so there is nothing to confirm).
 * - `denied`: the person did not allow adding to the gallery.
 * - `blocked`: refused earlier; a dialog has offered the settings.
 * - `busy`: the same file is already being saved (a second tap).
 */
export type SaveOutcome =
    'saved' | 'shared' | 'denied' | 'blocked' | 'busy' | 'failed';

/**
 * Whether the app may add to the gallery, asking when needed. iOS: "add
 * photos only", which never shows the library to the app. Android 11 and
 * later let an app add its own files without any permission; older
 * versions need the storage permission.
 */
async function mayAdd(): Promise<{ granted: boolean; canAskAgain: boolean }> {
    if (Platform.OS === 'android' && Number(Platform.Version) >= 30)
        return { granted: true, canAskAgain: true };
    return requestPermissionsAsync(true);
}

const saving = new Set<string>();

/** Keeps a conversation's file on the phone. Never throws. */
export async function saveToPhone(
    item: Saveable,
    from: { ws: Workspace; headers?: Headers; t: Translate },
): Promise<SaveOutcome> {
    const { ws, headers, t } = from;
    if (saving.has(item.uri)) return 'busy';
    saving.add(item.uri);
    try {
        if (item.kind === 'document') {
            await downloadAndShare({ ...item, ws, headers });
            return 'shared';
        }
        // Asked first: a refusal should not cost a download.
        const perm = await mayAdd();
        if (!perm.granted) {
            if (perm.canAskAgain) return 'denied';
            Alert.alert(
                t('inbox.save.deniedTitle'),
                t('inbox.save.deniedBody'),
                [
                    { text: t('common.cancel'), style: 'cancel' },
                    {
                        text: t('notifications.pushOpenSettings'),
                        onPress: () => void Linking.openSettings(),
                    },
                ],
            );
            return 'blocked';
        }
        const { file, dir } = await downloadToCache({ ...item, ws, headers });
        try {
            await Asset.create(file.uri);
        } finally {
            // The gallery has its own copy.
            dir.delete();
        }
        return 'saved';
    } catch {
        return 'failed';
    } finally {
        saving.delete(item.uri);
    }
}

/** What to tell the person, or null when a sheet or dialog said it all. */
export function saveNotice(
    item: Saveable,
    outcome: SaveOutcome,
): { key: MessageKey; tone: ToastTone } | null {
    switch (outcome) {
        case 'saved':
            return {
                key:
                    item.kind === 'video'
                        ? 'inbox.save.savedVideo'
                        : 'inbox.save.savedPhoto',
                tone: 'success',
            };
        case 'denied':
            return { key: 'inbox.save.denied', tone: 'error' };
        case 'failed':
            return { key: 'inbox.save.failed', tone: 'error' };
        case 'shared':
        case 'blocked':
        case 'busy':
            return null;
    }
}
