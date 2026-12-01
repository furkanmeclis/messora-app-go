import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { config } from '@/config';
import { AuthButton } from '@/features/auth/auth-ui';
import { useT } from '@/i18n/i18n';

WebBrowser.maybeCompleteAuthSession();

/** The client ID of the running platform, or undefined (button hidden). */
export function googleClientId(): string | undefined {
    return Platform.OS === 'ios'
        ? config.google.iosClientId
        : Platform.OS === 'android'
          ? config.google.androidClientId
          : undefined;
}

/**
 * Google's native sign-in with the server's nonce: the API issues a
 * single-use nonce (10 minutes), Google puts it into the ID token, and the
 * API checks it with the token's signature and audience. Rendered only
 * when the workspace allows Google and the app has a client ID for the
 * platform.
 */
export function GoogleSignInButton({
    webClientId,
    getNonce,
    onIdToken,
    onError,
    disabled,
}: {
    webClientId: string | null;
    getNonce: () => Promise<string>;
    onIdToken: (idToken: string, nonce: string) => Promise<void>;
    onError: (err: unknown) => void;
    disabled?: boolean;
}) {
    const t = useT();
    const [nonce, setNonce] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const pending = useRef(false);
    const [request, , promptAsync] = Google.useIdTokenAuthRequest({
        androidClientId: config.google.androidClientId,
        iosClientId: config.google.iosClientId,
        webClientId: webClientId ?? undefined,
        extraParams: nonce ? { nonce } : undefined,
        scopes: ['openid', 'email', 'profile'],
    });

    // Once a fresh nonce is part of the request, open Google's sheet and
    // hand its ID token (which carries the nonce) to the API.
    useEffect(() => {
        if (!pending.current || !nonce || !request) return;
        if (request.extraParams?.nonce !== nonce) return;
        pending.current = false;
        promptAsync()
            .then(async (res) => {
                if (res.type !== 'success') {
                    if (res.type === 'error') onError(res.error);
                    return;
                }
                const idToken =
                    res.params.id_token ?? res.authentication?.idToken;
                if (!idToken) throw new Error('no id token');
                await onIdToken(idToken, nonce);
            })
            .catch(onError)
            .finally(() => {
                setBusy(false);
                setNonce(null);
            });
    }, [nonce, request, promptAsync, onError, onIdToken]);

    return (
        <AuthButton
            testID="sign-in-google"
            label={t('auth.google')}
            variant="secondary"
            icon={<GoogleMark />}
            loading={busy}
            disabled={disabled || !request}
            onPress={() => {
                setBusy(true);
                pending.current = true;
                getNonce()
                    .then(setNonce)
                    .catch((err: unknown) => {
                        pending.current = false;
                        setBusy(false);
                        onError(err);
                    });
            }}
        />
    );
}

/** Google's four-colour "G", as its sign-in guidelines ask. */
function GoogleMark() {
    return (
        <Svg width={18} height={18} viewBox="0 0 48 48">
            <Path
                fill="#FFC107"
                d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
            />
            <Path
                fill="#FF3D00"
                d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
            />
            <Path
                fill="#4CAF50"
                d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
            />
            <Path
                fill="#1976D2"
                d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
            />
        </Svg>
    );
}
