/**
 * Browser side of passkeys (WebAuthn). The API sends WebAuthn Level 3 JSON
 * options and takes the credential back as JSON; modern browsers parse and
 * serialize these themselves (PublicKeyCredential.parse*OptionsFromJSON,
 * toJSON), older ones get the conversions below.
 */

export type JsonObject = Record<string, unknown>;

export function b64urlToBytes(s: string): Uint8Array<ArrayBuffer> {
    const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
    const bin = atob(b64 + pad);
    const out = new Uint8Array(new ArrayBuffer(bin.length));
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}

export function bytesToB64url(buf: ArrayBuffer | ArrayBufferView): string {
    const bytes =
        buf instanceof ArrayBuffer
            ? new Uint8Array(buf)
            : new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

type Descriptor = { id: string; type: string; transports?: string[] };

function descriptors(list: unknown) {
    return ((list as Descriptor[] | undefined) ?? []).map((d) => ({
        ...d,
        type: 'public-key' as const,
        id: b64urlToBytes(d.id),
        transports: d.transports as AuthenticatorTransport[] | undefined,
    }));
}

/** Creation options JSON → the browser's options (manual fallback). */
export function creationOptions(
    json: JsonObject,
): PublicKeyCredentialCreationOptions {
    const user = json.user as { id: string; name: string; displayName: string };
    return {
        ...(json as unknown as PublicKeyCredentialCreationOptions),
        challenge: b64urlToBytes(json.challenge as string),
        user: { ...user, id: b64urlToBytes(user.id) },
        excludeCredentials: descriptors(json.excludeCredentials),
    };
}

/** Request options JSON → the browser's options (manual fallback). */
export function requestOptions(
    json: JsonObject,
): PublicKeyCredentialRequestOptions {
    return {
        ...(json as unknown as PublicKeyCredentialRequestOptions),
        challenge: b64urlToBytes(json.challenge as string),
        allowCredentials: descriptors(json.allowCredentials),
    };
}

type ParsingPKC = typeof PublicKeyCredential & {
    parseCreationOptionsFromJSON?: (
        o: unknown,
    ) => PublicKeyCredentialCreationOptions;
    parseRequestOptionsFromJSON?: (
        o: unknown,
    ) => PublicKeyCredentialRequestOptions;
};

/** The credential as JSON (PublicKeyCredential.toJSON, or by hand). */
export function credentialJSON(cred: PublicKeyCredential): JsonObject {
    const withJSON = cred as PublicKeyCredential & { toJSON?: () => unknown };
    if (typeof withJSON.toJSON === 'function') {
        return withJSON.toJSON() as unknown as JsonObject;
    }
    const r = cred.response as AuthenticatorResponse & {
        attestationObject?: ArrayBuffer;
        authenticatorData?: ArrayBuffer;
        signature?: ArrayBuffer;
        userHandle?: ArrayBuffer | null;
        getTransports?: () => string[];
    };
    const response: JsonObject = {
        clientDataJSON: bytesToB64url(r.clientDataJSON),
    };
    if (r.attestationObject) {
        response.attestationObject = bytesToB64url(r.attestationObject);
        response.transports = r.getTransports?.() ?? [];
    }
    if (r.authenticatorData) {
        response.authenticatorData = bytesToB64url(r.authenticatorData);
    }
    if (r.signature) response.signature = bytesToB64url(r.signature);
    if (r.userHandle) response.userHandle = bytesToB64url(r.userHandle);
    return {
        id: cred.id,
        rawId: bytesToB64url(cred.rawId),
        type: cred.type,
        authenticatorAttachment: cred.authenticatorAttachment ?? undefined,
        clientExtensionResults: cred.getClientExtensionResults(),
        response,
    };
}

export function passkeysSupported(): boolean {
    return (
        typeof window !== 'undefined' &&
        typeof window.PublicKeyCredential === 'function' &&
        !!navigator.credentials
    );
}

/** Whether the browser offers passkeys in the username field's autofill. */
export async function conditionalMediationAvailable(): Promise<boolean> {
    if (!passkeysSupported()) return false;
    const pkc = PublicKeyCredential as typeof PublicKeyCredential & {
        isConditionalMediationAvailable?: () => Promise<boolean>;
    };
    try {
        return (await pkc.isConditionalMediationAvailable?.()) ?? false;
    } catch {
        return false;
    }
}

/** Whether this device itself can hold a passkey (screen lock, biometrics). */
export async function platformPasskeysAvailable(): Promise<boolean> {
    if (!passkeysSupported()) return false;
    try {
        return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch {
        return false;
    }
}

/** Creates a passkey from the API's creation options. */
export async function createPasskey(options: JsonObject): Promise<JsonObject> {
    const pkc = PublicKeyCredential as ParsingPKC;
    const publicKey = pkc.parseCreationOptionsFromJSON
        ? pkc.parseCreationOptionsFromJSON(options)
        : creationOptions(options);
    const cred = (await navigator.credentials.create({
        publicKey,
    })) as PublicKeyCredential | null;
    if (!cred) throw new DOMException('No credential', 'NotAllowedError');
    return credentialJSON(cred);
}

/**
 * Asks for a passkey with the API's request options: in the username
 * field's autofill (`conditional`) or in the browser's own dialog.
 */
export async function getPasskey(
    options: JsonObject,
    o: { conditional?: boolean; signal?: AbortSignal } = {},
): Promise<JsonObject | null> {
    const pkc = PublicKeyCredential as ParsingPKC;
    const publicKey = pkc.parseRequestOptionsFromJSON
        ? pkc.parseRequestOptionsFromJSON(options)
        : requestOptions(options);
    const cred = (await navigator.credentials.get({
        publicKey,
        signal: o.signal,
        ...(o.conditional
            ? { mediation: 'conditional' as CredentialMediationRequirement }
            : {}),
    })) as PublicKeyCredential | null;
    return cred ? credentialJSON(cred) : null;
}

/** A WebAuthn failure that is the person's choice (closed, timed out). */
export function isCancel(err: unknown): boolean {
    return (
        err instanceof DOMException &&
        (err.name === 'NotAllowedError' || err.name === 'AbortError')
    );
}

/** A short default device name from the user agent. */
export function deviceName(ua: string): string {
    if (/iPhone/.test(ua)) return 'iPhone';
    if (/iPad/.test(ua)) return 'iPad';
    if (/Android/.test(ua)) return 'Android';
    if (/Mac OS X|Macintosh/.test(ua)) return 'Mac';
    if (/Windows/.test(ua)) return 'Windows';
    if (/Linux/.test(ua)) return 'Linux';
    return 'Passkey';
}
