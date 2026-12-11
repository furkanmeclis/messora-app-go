// The widgets cannot read the app's bundled images: the mark and the
// Android icons are copied into the folder the app shares with its widgets
// (the App Group container on iOS), once per app version.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Asset } from 'expo-asset';
import { Directory, File } from 'expo-file-system';
import { widgetsDirectory } from 'expo-widgets';

import { appVersion } from '@/auth/device';

import type { WidgetImages } from './types';

const COPIED_KEY = 'messora.widgets.assets.v1';

const SOURCES: Record<keyof WidgetImages, { file: string; module: number }> = {
    markLight: {
        file: 'messora-mark-light.png',
        module: require('../../assets/images/widgets/messora-mark-light.png'),
    },
    markDark: {
        file: 'messora-mark-dark.png',
        module: require('../../assets/images/widgets/messora-mark-dark.png'),
    },
    markMono: {
        file: 'messora-mark-mono.png',
        module: require('../../assets/images/widgets/messora-mark-mono.png'),
    },
    lockLight: {
        file: 'lock-light.png',
        module: require('../../assets/images/widgets/lock-light.png'),
    },
    lockDark: {
        file: 'lock-dark.png',
        module: require('../../assets/images/widgets/lock-dark.png'),
    },
    eyeOffLight: {
        file: 'eye-off-light.png',
        module: require('../../assets/images/widgets/eye-off-light.png'),
    },
    eyeOffDark: {
        file: 'eye-off-dark.png',
        module: require('../../assets/images/widgets/eye-off-dark.png'),
    },
    warningLight: {
        file: 'warning-light.png',
        module: require('../../assets/images/widgets/warning-light.png'),
    },
    warningDark: {
        file: 'warning-dark.png',
        module: require('../../assets/images/widgets/warning-dark.png'),
    },
    megaphoneLight: {
        file: 'megaphone-light.png',
        module: require('../../assets/images/widgets/megaphone-light.png'),
    },
    megaphoneDark: {
        file: 'megaphone-dark.png',
        module: require('../../assets/images/widgets/megaphone-dark.png'),
    },
};

const KEYS = Object.keys(SOURCES) as (keyof WidgetImages)[];

const NO_IMAGES = Object.fromEntries(KEYS.map((k) => [k, ''])) as WidgetImages;

function sharedDir(): Directory | null {
    // Null without an App Group (web, tests, a misconfigured build).
    return widgetsDirectory ? new Directory(widgetsDirectory) : null;
}

/** The images' URIs in the shared folder (empty strings when unavailable). */
export function widgetImages(): WidgetImages {
    const dir = sharedDir();
    if (!dir) return NO_IMAGES;
    return Object.fromEntries(
        KEYS.map((k) => [k, new File(dir, SOURCES[k].file).uri]),
    ) as WidgetImages;
}

let copying: Promise<WidgetImages> | null = null;

/**
 * Copies the images into the shared folder after an install or an update,
 * and returns their URIs. A failure leaves the widgets without images
 * (they fall back to SF Symbols on iOS and draw no icon on Android).
 */
export function ensureWidgetImages(): Promise<WidgetImages> {
    copying ??= copyImages().catch(() => {
        copying = null;
        return NO_IMAGES;
    });
    return copying;
}

async function copyImages(): Promise<WidgetImages> {
    const dir = sharedDir();
    if (!dir) return NO_IMAGES;
    const version = appVersion();
    const images = widgetImages();
    const done = await AsyncStorage.getItem(COPIED_KEY).catch(() => null);
    const present = KEYS.every((k) => new File(images[k]).exists);
    if (done === version && present) return images;
    if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    for (const k of KEYS) {
        const asset = Asset.fromModule(SOURCES[k].module);
        await asset.downloadAsync();
        if (!asset.localUri) throw new Error(`no local file for ${k}`);
        const target = new File(dir, SOURCES[k].file);
        if (target.exists) target.delete();
        new File(asset.localUri).copy(target);
    }
    await AsyncStorage.setItem(COPIED_KEY, version).catch(() => undefined);
    return images;
}
