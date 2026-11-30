import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { config } from '@/config';
import { useT } from '@/i18n/i18n';
import { Button } from '@/ui';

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
        <Button
            testID="sign-in-google"
            label={t('auth.google')}
            variant="secondary"
            size="lg"
            block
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
