import * as AppleAuthentication from 'expo-apple-authentication';
import { useState } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/design/theme';
import { AUTH_HEIGHT } from '@/features/auth/auth-ui';

import { isCanceled } from './google';

export type AppleAnswer = {
    idToken: string;
    nonce: string;
    authorizationCode?: string;
};

/**
 * Apple's own button and sheet with the server's nonce. Only the e-mail
 * address is asked for: the app signs in to accounts that exist, so it needs
 * no name. The authorization code lets the server end the connection at
 * Apple when the account is deleted.
 */
export function AppleSignInButton({
    getNonce,
    onAnswer,
    onError,
    disabled,
}: {
    getNonce: () => Promise<string>;
    onAnswer: (answer: AppleAnswer) => Promise<void>;
    onError: (err: unknown) => void;
    disabled?: boolean;
}) {
    const { scheme, radius } = useTheme();
    const [busy, setBusy] = useState(false);
    const inactive = Boolean(disabled || busy);

    const signIn = async () => {
        if (inactive) return;
        setBusy(true);
        try {
            const nonce = await getNonce();
            const credential = await AppleAuthentication.signInAsync({
                requestedScopes: [
                    AppleAuthentication.AppleAuthenticationScope.EMAIL,
                ],
                nonce,
            });
            if (!credential.identityToken) throw new Error('no id token');
            await onAnswer({
                idToken: credential.identityToken,
                nonce,
                authorizationCode: credential.authorizationCode ?? undefined,
            });
        } catch (err) {
            if (!isCanceled(err)) onError(err);
        } finally {
            setBusy(false);
        }
    };

    return (
        <View
            style={{
                opacity: inactive ? 0.45 : 1,
                pointerEvents: inactive ? 'none' : 'auto',
            }}
        >
            <AppleAuthentication.AppleAuthenticationButton
                testID="sign-in-apple"
                buttonType={
                    AppleAuthentication.AppleAuthenticationButtonType.CONTINUE
                }
                buttonStyle={
                    scheme === 'dark'
                        ? AppleAuthentication.AppleAuthenticationButtonStyle
                              .WHITE
                        : AppleAuthentication.AppleAuthenticationButtonStyle
                              .BLACK
                }
                cornerRadius={radius.lg + 2}
                style={{ width: '100%', height: AUTH_HEIGHT }}
                onPress={() => void signIn()}
            />
        </View>
    );
}
