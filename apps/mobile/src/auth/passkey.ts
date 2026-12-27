import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { Passkey } from 'react-native-passkey';

import type { Schemas } from '@/api/client';

type Capabilities = Schemas['MobileAuthCapabilities'];
/** A WebAuthn message as JSON, passed on between the server and the system. */
type Json = Record<string, unknown>;

/** Why the system's passkey sheet gave no answer. */
export type PasskeyProblem = 'none' | 'exists' | 'unsupported' | 'failed';

export class PasskeyError extends Error {
    constructor(readonly problem: PasskeyProblem) {
        super(`passkey: ${problem}`);
        this.name = 'PasskeyError';
    }
}

/** Passkeys are offered: the server is set up for them and so is the phone. */
export function offersPasskeys(caps: Capabilities | undefined): boolean {
    return Boolean(caps?.passkeys) && Passkey.isSupported();
}

/** The platform the ceremony is bound to on the server. */
export function passkeyPlatform(): Schemas['MobilePlatform'] {
    return Platform.OS === 'ios' ? 'ios' : 'android';
}

/** Asks for a passkey to sign in with; null when the person closes the sheet. */
export function getPasskey(options: Json): Promise<Json | null> {
    return ask(() =>
        Passkey.get(options as unknown as Parameters<typeof Passkey.get>[0]),
    );
}

/** Creates a passkey on this device; null when the person closes the sheet. */
export function createPasskey(options: Json): Promise<Json | null> {
    return ask(() =>
        Passkey.create(
            options as unknown as Parameters<typeof Passkey.create>[0],
        ),
    );
}

/** The first name of a new passkey: the phone's. */
export function passkeyName(): string {
    const name =
        Device.deviceName ||
        Device.modelName ||
        (Platform.OS === 'ios' ? 'iPhone' : 'Android');
    return name.trim().slice(0, 64);
}

async function ask(run: () => Promise<unknown>): Promise<Json | null> {
    try {
        return (await run()) as Json;
    } catch (err) {
        // The library rejects with plain objects: { error, message }.
        switch ((err as { error?: string } | null)?.error) {
            case 'UserCancelled':
            case 'Aborted':
                return null;
            case 'NoCredentials':
                throw new PasskeyError('none');
            case 'CredentialAlreadyExists':
                throw new PasskeyError('exists');
            case 'NotSupported':
            case 'NoCreateOption':
                throw new PasskeyError('unsupported');
            default:
                throw new PasskeyError('failed');
        }
    }
}
