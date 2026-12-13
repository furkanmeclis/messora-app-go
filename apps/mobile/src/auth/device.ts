import * as Application from 'expo-application';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { Schemas } from '@/api/client';

import { guardKeychain } from './token-store';

const INSTALLATION_KEY = 'messora.installation';

let cached: Promise<string> | null = null;

/**
 * The app's random installation ID: created once, kept in the keychain
 * (never backed up to another device), and sent with every sign-in and
 * refresh. The API binds each device record and refresh token to it.
 */
export function installationId(): Promise<string> {
    cached ??= (async () => {
        const opts = {
            keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
        };
        const existing = await guardKeychain(() =>
            SecureStore.getItemAsync(INSTALLATION_KEY, opts),
        );
        if (existing && existing.length >= 16) return existing;
        const id = `msi_${Crypto.randomUUID().replace(/-/g, '')}`;
        await guardKeychain(() =>
            SecureStore.setItemAsync(INSTALLATION_KEY, id, opts),
        );
        return id;
    })().catch((err: unknown) => {
        cached = null;
        throw err;
    });
    return cached;
}

/** For tests. */
export function resetInstallationCache() {
    cached = null;
}

export function appVersion(): string {
    const v = Application.nativeApplicationVersion ?? '0.0.0';
    const b = Application.nativeBuildVersion;
    return (b ? `${v} (${b})` : v).slice(0, 40);
}

/** What the API records about this device (names it in Devices and sessions). */
export async function deviceInput(
    locale: string,
): Promise<Schemas['MobileDeviceInput']> {
    const name =
        Device.deviceName ||
        [Device.manufacturer, Device.modelName].filter(Boolean).join(' ') ||
        (Platform.OS === 'ios' ? 'iPhone' : 'Android');
    return {
        installation_id: await installationId(),
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        name: name.slice(0, 100),
        os_version:
            `${Device.osName ?? Platform.OS} ${Device.osVersion ?? String(Platform.Version)}`.slice(
                0,
                40,
            ),
        app_version: appVersion(),
        locale,
    };
}
