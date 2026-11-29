import { useQuery } from '@tanstack/react-query';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/error-message';
import { parseWorkspaceHost } from '@/api/host';
import { googleClientId, GoogleSignInButton } from '@/auth/google-button';
import {
    fetchCapabilities,
    useAuthActions,
    type SignInOutcome,
    type SignInTarget,
} from '@/auth/use-auth';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { IconButton, Button, Text, TextField, useToast } from '@/ui';
import { WorkspaceAvatar } from '@/navigation/workspace-switcher';
import type { Workspace } from '@/workspace/workspaces';

type Step =
    | { kind: 'credentials' }
    | { kind: 'mfa'; mfaToken: string; recovery: boolean };

/**
 * Signing in to a host: e-mail and password or Google, then the
 * authenticator code when two-factor authentication is on.
 */
export default function SignIn() {
    const t = useT();
    const router = useRouter();
    const toast = useToast();
    const insets = useSafeAreaInsets();
    const { colors, spacing } = useTheme();
    const params = useLocalSearchParams<{ origin?: string }>();
    const target = useMemo<SignInTarget | null>(() => {
        const h = parseWorkspaceHost(params.origin ?? '', {
            allowInsecure: __DEV__,
        });
        return h ? { host: h.host, origin: h.origin } : null;
    }, [params.origin]);
    const auth = useAuthActions();
    const caps = useQuery({
        queryKey: ['public', target?.origin ?? '-', 'mobile-capabilities'],
        enabled: Boolean(target),
        meta: { persist: false },
        staleTime: 60_000,
        queryFn: () => fetchCapabilities(target!),
    });
    const [step, setStep] = useState<Step>({ kind: 'credentials' });
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    if (!target) return <Redirect href="/workspace/add" />;
    const workspace = caps.data?.workspace ?? null;
    const showGoogle =
        Boolean(caps.data?.google.enabled) && Boolean(googleClientId());

    const done = (ws: Workspace) => {
        toast.show(
            t('auth.welcomeBack', { name: ws.user?.name ?? ws.name }),
            'success',
        );
        router.dismissAll();
        router.replace('/inbox');
    };

    const handle = async (run: () => Promise<SignInOutcome | Workspace>) => {
        setBusy(true);
        setError(null);
        try {
            const out = await run();
            if ('kind' in out) {
                if (out.kind === 'mfa')
                    setStep({
                        kind: 'mfa',
                        mfaToken: out.mfaToken,
                        recovery: false,
                    });
                else done(out.workspace);
            } else done(out);
        } catch (err) {
            setError(errorMessage(t, err));
        } finally {
            setBusy(false);
        }
    };

    const submitPassword = () =>
        handle(() =>
            auth.signInWithPassword(target, email, password, workspace?.id),
        );

    const submitMfa = () => {
        if (step.kind !== 'mfa') return;
        const answer = step.recovery
            ? { recovery_code: code.trim().toLowerCase() }
            : { code: code.replace(/\D/g, '') };
        return handle(() => auth.completeMfa(target, step.mfaToken, answer));
    };

    const header = (
        <View style={{ gap: spacing.md, alignItems: 'flex-start' }}>
            {workspace ? (
                <WorkspaceAvatar
                    ws={{ name: workspace.name, logoUrl: workspace.logo_url }}
                    size={48}
                />
            ) : null}
            <Text variant="title">
                {step.kind === 'mfa'
                    ? t('auth.mfaTitle')
                    : t('auth.signInTo', {
                          host: workspace?.name ?? target.host,
                      })}
            </Text>
            <Text color="textMuted">
                {step.kind === 'mfa'
                    ? step.recovery
                        ? t('auth.mfaRecoveryBody')
                        : t('auth.mfaBody')
                    : t('auth.signInBody')}
            </Text>
        </View>
    );

    return (
        <KeyboardAvoidingView
            style={{ flex: 1, backgroundColor: colors.background }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                    padding: spacing.xl,
                    paddingTop: insets.top + spacing.xl,
                    paddingBottom: insets.bottom + spacing.xl,
                    gap: spacing.lg,
                    width: '100%',
                    maxWidth: 480,
                    alignSelf: 'center',
                }}
            >
                {header}
                {step.kind === 'credentials' ? (
                    <>
                        <TextField
                            testID="sign-in-email"
                            label={t('auth.email')}
                            placeholder={t('auth.emailPlaceholder')}
                            value={email}
                            onChangeText={setEmail}
                            autoCapitalize="none"
                            autoCorrect={false}
                            autoComplete="email"
                            keyboardType="email-address"
                            textContentType="username"
                            returnKeyType="next"
                        />
                        <View>
                            <TextField
                                testID="sign-in-password"
                                label={t('auth.password')}
                                value={password}
                                onChangeText={setPassword}
                                secureTextEntry={!showPassword}
                                autoCapitalize="none"
                                autoComplete="current-password"
                                textContentType="password"
                                returnKeyType="go"
                                onSubmitEditing={() => void submitPassword()}
                                error={error}
                                style={{ paddingRight: 52 }}
                            />
                            <IconButton
                                icon={showPassword ? EyeOff : Eye}
                                label={
                                    showPassword
                                        ? t('auth.hidePassword')
                                        : t('auth.showPassword')
                                }
                                tone="textMuted"
                                onPress={() => setShowPassword((v) => !v)}
                                style={{
                                    position: 'absolute',
                                    right: 2,
                                    top: 26,
                                }}
                            />
                        </View>
                        <Button
                            testID="sign-in-submit"
                            label={
                                busy ? t('auth.signingIn') : t('auth.signIn')
                            }
                            size="lg"
                            block
                            loading={busy}
                            disabled={!email.trim() || !password}
                            onPress={() => void submitPassword()}
                        />
                        {caps.data?.password_reset ? (
                            <Button
                                label={t('auth.forgot')}
                                variant="ghost"
                                onPress={() =>
                                    void WebBrowser.openBrowserAsync(
                                        `${target.origin}/forgot-password`,
                                    )
                                }
                            />
                        ) : null}
                        {showGoogle ? (
                            <>
                                <View
                                    style={{
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        gap: spacing.md,
                                    }}
                                >
                                    <View
                                        style={{
                                            flex: 1,
                                            height: 1,
                                            backgroundColor: colors.border,
                                        }}
                                    />
                                    <Text variant="caption" color="textMuted">
                                        {t('auth.or')}
                                    </Text>
                                    <View
                                        style={{
                                            flex: 1,
                                            height: 1,
                                            backgroundColor: colors.border,
                                        }}
                                    />
                                </View>
                                <GoogleSignInButton
                                    webClientId={
                                        caps.data?.google.web_client_id ?? null
                                    }
                                    disabled={busy}
                                    getNonce={async () =>
                                        (await auth.googleNonce(target)).nonce
                                    }
                                    onIdToken={(idToken, nonce) =>
                                        handle(() =>
                                            auth.signInWithGoogle(
                                                target,
                                                idToken,
                                                nonce,
                                            ),
                                        )
                                    }
                                    onError={(err) =>
                                        setError(errorMessage(t, err))
                                    }
                                />
                            </>
                        ) : null}
                    </>
                ) : (
                    <>
                        <TextField
                            testID="sign-in-code"
                            label={
                                step.recovery
                                    ? t('auth.mfaRecovery')
                                    : t('auth.mfaCode')
                            }
                            value={code}
                            onChangeText={setCode}
                            keyboardType={
                                step.recovery ? 'default' : 'number-pad'
                            }
                            autoCapitalize="none"
                            autoComplete={
                                step.recovery ? 'off' : 'one-time-code'
                            }
                            textContentType="oneTimeCode"
                            maxLength={step.recovery ? 11 : 6}
                            error={error}
                            autoFocus
                            returnKeyType="go"
                            onSubmitEditing={() => void submitMfa()}
                        />
                        <Button
                            testID="sign-in-verify"
                            label={t('auth.verify')}
                            icon={ShieldCheck}
                            size="lg"
                            block
                            loading={busy}
                            disabled={
                                step.recovery
                                    ? code.trim().length < 10
                                    : code.replace(/\D/g, '').length !== 6
                            }
                            onPress={() => void submitMfa()}
                        />
                        <Button
                            label={
                                step.recovery
                                    ? t('auth.useCode')
                                    : t('auth.useRecovery')
                            }
                            icon={KeyRound}
                            variant="ghost"
                            onPress={() => {
                                setCode('');
                                setError(null);
                                setStep({ ...step, recovery: !step.recovery });
                            }}
                        />
                        <Button
                            label={t('auth.startOver')}
                            variant="ghost"
                            onPress={() => {
                                setCode('');
                                setError(null);
                                setStep({ kind: 'credentials' });
                            }}
                        />
                    </>
                )}
                {step.kind === 'credentials' ? (
                    <Button
                        label={t('auth.otherAddress')}
                        variant="ghost"
                        onPress={() =>
                            router.canGoBack()
                                ? router.back()
                                : router.replace('/workspace/add')
                        }
                    />
                ) : null}
            </ScrollView>
        </KeyboardAvoidingView>
    );
}
