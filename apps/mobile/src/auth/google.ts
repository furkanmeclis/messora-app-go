import { AuthRequest, exchangeCodeAsync } from 'expo-auth-session';
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import type { Schemas } from '@/api/client';
import { config } from '@/config';

type Capabilities = Schemas['MobileAuthCapabilities'];

/** modules/google-sign-in: Android's Credential Manager. */
const native = requireOptionalNativeModule<{
    signIn(webClientId: string, nonce: string): Promise<string>;
}>('MessoraGoogleSignIn');

const discovery = {
    authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenEndpoint: 'https://oauth2.googleapis.com/token',
};

/** Apple sign-in: iOS only, and only when the server offers it. */
export function offersApple(caps: Capabilities | undefined): boolean {
    return Platform.OS === 'ios' && Boolean(caps?.apple?.enabled);
}

/**
 * Whether Google can be offered here. Android signs in for the server's web
 * client; iOS needs a client ID of its own in this build, and Apple next to
 * it (App Review 4.8: no third-party sign-in without an equivalent one).
 */
export function offersGoogle(caps: Capabilities | undefined): boolean {
    if (!caps?.google.enabled) return false;
    if (Platform.OS === 'android')
        return (
            caps.google.android !== false &&
            Boolean(caps.google.web_client_id) &&
            Boolean(native)
        );
    if (Platform.OS === 'ios')
        return (
            caps.google.ios !== false &&
            Boolean(config.google.iosClientId) &&
            offersApple(caps)
        );
    return false;
}

/** The redirect of an iOS client: its ID reversed, as a URL scheme. */
export function iosRedirectUri(clientId: string): string {
    return `${clientId.split('.').reverse().join('.')}:/oauthredirect`;
}

/**
 * Asks Google for an ID token that carries the server's nonce. Returns null
 * when the person closes Google's sheet.
 */
export async function googleIdToken(
    webClientId: string | null | undefined,
    nonce: string,
): Promise<string | null> {
    if (Platform.OS === 'android') {
        if (!native || !webClientId) throw new Error('no Google sign-in');
        try {
            return await native.signIn(webClientId, nonce);
        } catch (err) {
            if (isCanceled(err)) return null;
            throw err;
        }
    }
    const clientId = config.google.iosClientId;
    if (!clientId) throw new Error('no Google client ID');
    const redirectUri = iosRedirectUri(clientId);
    const request = new AuthRequest({
        clientId,
        redirectUri,
        scopes: ['openid', 'email', 'profile'],
        usePKCE: true,
        extraParams: { nonce },
    });
    const res = await request.promptAsync(discovery);
    if (res.type === 'error') throw res.error ?? new Error('Google failed');
    if (res.type !== 'success') return null;
    const token = await exchangeCodeAsync(
        {
            clientId,
            redirectUri,
            code: res.params.code ?? '',
            extraParams: { code_verifier: request.codeVerifier ?? '' },
        },
        discovery,
    );
    if (!token.idToken) throw new Error('no id token');
    return token.idToken;
}

/** The person closed Apple's or Google's sheet. */
export function isCanceled(err: unknown): boolean {
    return (
        err instanceof Error &&
        (err as { code?: unknown }).code === 'ERR_REQUEST_CANCELED'
    );
}
