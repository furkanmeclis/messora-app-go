import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

const KEY = 'messora.reports.install';

let cached: Promise<string> | null = null;

/**
 * A random ID for error reports only: made at the first report, kept in
 * the keychain on this device, never the user's ID and not the installation
 * ID the sign-in uses. The server stores only its hash.
 */
export function reportInstallId(): Promise<string> {
    cached ??= (async () => {
        const opts = {
            keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
        };
        const existing = await SecureStore.getItemAsync(KEY, opts).catch(
            () => null,
        );
        if (existing && existing.length >= 16) return existing;
        const id = Crypto.randomUUID().replace(/-/g, '');
        await SecureStore.setItemAsync(KEY, id, opts).catch(() => undefined);
        return id;
    })();
    return cached;
}
