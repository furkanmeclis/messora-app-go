import * as SecureStore from 'expo-secure-store';

import { captureError } from '@/reporting/reporter';

/**
 * Session tokens, one entry per signed-in workspace, in the platform
 * keychain (iOS Keychain, Android Keystore-backed storage) via
 * expo-secure-store. Never in AsyncStorage, never in the query cache.
 */

export type StoredSession = {
    /** Where the session was created ("https://app.messora.tech"). */
    origin?: string;
    accessToken: string;
    refreshToken?: string;
    /** ISO time the access token expires. */
    expiresAt?: string;
    /** ISO time the refresh token (and so the session) ends. */
    refreshExpiresAt?: string;
    sessionId?: string;
    /** The device record of this installation in the workspace. */
    deviceId?: string;
};

const PREFIX = 'messora.session.';

/** SecureStore keys allow only [A-Za-z0-9._-]. */
export function sessionKey(id: string): string {
    return PREFIX + id.toLowerCase().replace(/[^a-z0-9._-]/g, '_');
}

const options: SecureStore.SecureStoreOptions = {
    // Readable after the first unlock so background refreshes and push
    // handlers can use it; never migrated to another device by backups.
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export async function readSession(id: string): Promise<StoredSession | null> {
    const raw = await SecureStore.getItemAsync(sessionKey(id), options);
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

/**
 * The keychain refused to store or read a secret (a locked device, a missing
 * entitlement in a broken build). Shown as its own message, not "Something
 * went wrong", and sent to the error reports.
 */
export class SecureStorageError extends Error {
    constructor(cause: unknown) {
        super(cause instanceof Error ? cause.message : String(cause));
        this.name = 'SecureStorageError';
    }
}

/** Runs a keychain call; a failure is reported and becomes SecureStorageError. */
export async function guardKeychain<T>(call: () => Promise<T>): Promise<T> {
    try {
        return await call();
    } catch (err) {
        const wrapped = new SecureStorageError(err);
        void captureError(wrapped);
        throw wrapped;
    }
}

export async function writeSession(
    id: string,
    session: StoredSession,
): Promise<void> {
    await guardKeychain(() =>
        SecureStore.setItemAsync(
            sessionKey(id),
            JSON.stringify(session),
            options,
        ),
    );
}

export async function clearSession(id: string): Promise<void> {
    await SecureStore.deleteItemAsync(sessionKey(id), options);
}

/** The pair the API returns from sign-in, MFA, refresh and switch. */
export type SessionPayload = {
    access_token: string;
    access_expires_at: string;
    refresh_token: string;
    refresh_expires_at: string;
    session_id: string;
    device_id: string;
};

export function toStoredSession(
    s: SessionPayload,
    origin: string,
): StoredSession {
    return {
        origin,
        accessToken: s.access_token,
        refreshToken: s.refresh_token,
        expiresAt: s.access_expires_at,
        refreshExpiresAt: s.refresh_expires_at,
        sessionId: s.session_id,
        deviceId: s.device_id,
    };
}
