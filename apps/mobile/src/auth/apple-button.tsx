import * as AppleAuthentication from 'expo-apple-authentication';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/design/theme';
import { AUTH_HEIGHT } from '@/features/auth/auth-ui';
import { useT } from '@/i18n/i18n';
import { MAX_FONT_SCALE, systemType } from '@/ui/kit';

import { isCanceled } from './google';

export type AppleAnswer = {
    idToken: string;
    nonce: string;
    authorizationCode?: string;
};

/** Apple's logo as the Human Interface Guidelines' button shows it. */
const APPLE_LOGO =
    'M16.37 1.43c0 1.14-.49 2.27-1.18 3.08-.74.9-1.99 1.57-2.99 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.57-2.27 1.21-2.98.8-.94 2.14-1.64 3.25-1.68.03.13.05.28.05.43zm4.56 15.71c-.03.07-.46 1.58-1.52 3.12-.94 1.34-1.94 2.71-3.43 2.71-1.52 0-1.9-.88-3.63-.88-1.7 0-2.3.91-3.67.91-1.38 0-2.33-1.26-3.43-2.8-1.29-1.82-2.32-4.63-2.32-7.28 0-4.28 2.8-6.55 5.55-6.55 1.45 0 2.68.95 3.6.95.87 0 2.22-1.01 3.9-1.01.61 0 2.89.06 4.37 2.19-.13.09-2.38 1.37-2.38 4.19 0 3.26 2.85 4.42 2.96 4.45z';

/**
 * "Continue with Apple" and Apple's sheet with the server's nonce. Only the e-mail
 * address is asked for: the app signs in to accounts that exist, so it needs
 * no name. The authorization code lets the server end the connection at
 * Apple when the account is deleted.
 *
 * The button is drawn by the app (black on light, white on dark, Apple's
 * logo and title as the Human Interface Guidelines describe) rather than
 * `AppleAuthenticationButton`: Apple's button takes its title from the
 * phone's language for the app, so with the app in English on a Turkish
 * phone it read "Apple ile Devam Et". The title here follows the app.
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
    const t = useT();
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

    const dark = scheme === 'dark';
    const fg = dark ? '#000000' : '#FFFFFF';
    const label = t('app.continueWithApple');
    return (
        <Pressable
            testID="sign-in-apple"
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled: inactive, busy }}
            disabled={inactive}
            onPress={() => void signIn()}
            style={({ pressed }) => ({
                height: AUTH_HEIGHT,
                width: '100%',
                borderRadius: radius.lg + 2,
                backgroundColor: dark ? '#FFFFFF' : '#000000',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                opacity: inactive ? 0.45 : pressed ? 0.8 : 1,
            })}
        >
            <Svg width={18} height={20} viewBox="0 0 24 24" accessible={false}>
                <Path d={APPLE_LOGO} fill={fg} />
            </Svg>
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                numberOfLines={1}
                style={[systemType.headline, { color: fg, fontSize: 19 }]}
            >
                {label}
            </Text>
        </Pressable>
    );
}
