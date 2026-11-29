import * as SecureStore from 'expo-secure-store';

/**
 * Session tokens, one per workspace host, in the platform keychain
 * (iOS Keychain, Android Keystore-backed storage) via expo-secure-store.
 * Never in AsyncStorage, never in the query cache.
 */

export type StoredSession = {
    accessToken: string;
    refreshToken?: string;
    /** ISO time the access token expires. */
    expiresAt?: string;
};

const PREFIX = 'messora.session.';

/** SecureStore keys allow only [A-Za-z0-9._-]. */
export function sessionKey(host: string): string {
    return PREFIX + host.toLowerCase().replace(/[^a-z0-9._-]/g, '_');
}

const options: SecureStore.SecureStoreOptions = {
    // Readable after the first unlock so background refreshes and push
    // handlers can use it; never migrated to another device by backups.
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export async function readSession(host: string): Promise<StoredSession | null> {
    const raw = await SecureStore.getItemAsync(sessionKey(host), options);
    if (!raw) return null;
    try {
        const v = JSON.parse(raw) as Partial<StoredSession>;
        return typeof v.accessToken === 'string' && v.accessToken
            ? (v as StoredSession)
            : null;
    } catch {
        return null;
    }
}

export async function writeSession(
    host: string,
    session: StoredSession,
): Promise<void> {
    await SecureStore.setItemAsync(
        sessionKey(host),
        JSON.stringify(session),
        options,
    );
}

export async function clearSession(host: string): Promise<void> {
    await SecureStore.deleteItemAsync(sessionKey(host), options);
}
