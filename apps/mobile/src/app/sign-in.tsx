import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Eye, EyeOff, KeyRound, Lock, Mail, Server } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { Pressable, Text, View, type TextInputInstance } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/error-message';
import { parseWorkspaceHost } from '@/api/host';
import { AppleSignInButton } from '@/auth/apple-button';
import { offersApple, offersGoogle } from '@/auth/google';
import { GoogleSignInButton } from '@/auth/google-button';
import {
    fetchCapabilities,
    useAuthActions,
    type SignInOutcome,
    type SignInTarget,
} from '@/auth/use-auth';
import { config } from '@/config';
import { useTheme } from '@/design/theme';
import {
    AuthButton,
    AuthDivider,
    AuthField,
    AuthLink,
} from '@/features/auth/auth-ui';
import { useT } from '@/i18n/i18n';
import { linkedWorkspace } from '@/navigation/app-links';
import { takePendingLink } from '@/navigation/pending-link';
import { WorkspaceAvatar } from '@/navigation/workspace-switcher';
import { MAX_FONT_SCALE, systemType, useToast } from '@/ui/kit';
import { MessoraMark } from '@/ui/logo';
import type { Workspace } from '@/workspace/workspaces';

type Step =
    | { kind: 'credentials' }
    | { kind: 'mfa'; mfaToken: string; recovery: boolean };

/**
 * Signing in. Without an `origin` the shared Messora address is used, so a
 * new user sees the e-mail and password form straight away; a company
 * address or custom domain is chosen from the link at the bottom.
 */
export default function SignIn() {
    const t = useT();
    const router = useRouter();
    const toast = useToast();
    const insets = useSafeAreaInsets();
    const { colors, spacing } = useTheme();
    // `workspace`: the workspace a link named (src/app/open.tsx); at the
    // shared host the sign-in opens it when the person belongs to it.
    const params = useLocalSearchParams<{
        origin?: string;
        workspace?: string;
    }>();
    const target = useMemo<SignInTarget | null>(() => {
        const h = parseWorkspaceHost(params.origin || config.defaultHost, {
            allowInsecure: __DEV__,
        });
        return h ? { host: h.host, origin: h.origin } : null;
    }, [params.origin]);
    const shared = !params.origin || target?.host === config.defaultHost;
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
    const passwordRef = useRef<TextInputInstance>(null);

    if (!target) return null;
    const workspace = caps.data?.workspace ?? null;
    const showApple = offersApple(caps.data);
    const showGoogle = offersGoogle(caps.data);

    const done = (ws: Workspace) => {
        toast.show(
            t('auth.welcomeBack', { name: ws.user?.name ?? ws.name }),
            'success',
        );
        router.dismissAll();
        // A link that waited for this sign-in opens now (src/app/open.tsx).
        void takePendingLink().then((url) =>
            url
                ? router.replace({
                      pathname: '/open',
                      params: { url, after: '1' },
                  })
                : router.replace('/inbox'),
        );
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

    const canSubmit = Boolean(email.trim()) && Boolean(password);
    const submitPassword = () => {
        if (!canSubmit || busy) return;
        void handle(() =>
            auth.signInWithPassword(
                target,
                email,
                password,
                workspace?.id ?? linkedWorkspace(params.workspace),
            ),
        );
    };

    const codeOk =
        step.kind === 'mfa' &&
        (step.recovery
            ? code.trim().length >= 10
            : code.replace(/\D/g, '').length === 6);
    const submitMfa = () => {
        if (step.kind !== 'mfa' || !codeOk || busy) return;
        const answer = step.recovery
            ? { recovery_code: code.trim().toLowerCase() }
            : { code: code.replace(/\D/g, '') };
        void handle(() => auth.completeMfa(target, step.mfaToken, answer));
    };

    const muted = colors.textMuted;
    const iconSize = 18;

    const title =
        step.kind === 'mfa'
            ? t('auth.mfaTitle')
            : workspace && !shared
              ? t('auth.signInTo', { host: workspace.name })
              : t('auth.signInHeadline');
    const body =
        step.kind === 'mfa'
            ? step.recovery
                ? t('auth.mfaRecoveryBody')
                : t('auth.mfaBody')
            : t('auth.signInBody');

    return (
        <View
            testID="sign-in-screen"
            style={{ flex: 1, backgroundColor: colors.background }}
        >
            <KeyboardAwareScrollView
                bottomOffset={spacing.xl}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                    flexGrow: 1,
                    paddingTop: insets.top + spacing.xxl,
                    paddingBottom: insets.bottom + spacing.lg,
                    paddingHorizontal: spacing.xl,
                    alignItems: 'center',
                }}
            >
                <View style={{ width: '100%', maxWidth: 420, flexGrow: 1 }}>
                    {/* Brand and title */}
                    <View
                        style={{
                            alignItems: 'center',
                            gap: spacing.md,
                            marginTop: spacing.xl,
                            marginBottom: spacing.xxl,
                        }}
                    >
                        {workspace && !shared ? (
                            <WorkspaceAvatar
                                ws={{
                                    name: workspace.name,
                                    logoUrl: workspace.logo_url,
                                }}
                                size={72}
                            />
                        ) : (
                            <MessoraMark
                                size={72}
                                title={t('common.appName')}
                            />
                        )}
                        <Text
                            role="heading"
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.title,
                                {
                                    fontSize: 26,
                                    lineHeight: 32,
                                    color: colors.text,
                                    textAlign: 'center',
                                },
                            ]}
                        >
                            {title}
                        </Text>
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.subhead,
                                { color: muted, textAlign: 'center' },
                            ]}
                        >
                            {body}
                        </Text>
                        {!shared ? (
                            <Pressable
                                testID="sign-in-host-chip"
                                accessibilityRole="button"
                                accessibilityLabel={t('auth.changeAddress')}
                                onPress={() =>
                                    router.replace({ pathname: '/sign-in' })
                                }
                                style={({ pressed }) => ({
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: 6,
                                    paddingHorizontal: spacing.md,
                                    paddingVertical: 6,
                                    borderRadius: 999,
                                    backgroundColor: colors.primarySoft,
                                    opacity: pressed ? 0.7 : 1,
                                })}
                            >
                                <Server
                                    color={colors.onPrimarySoft}
                                    size={14}
                                />
                                <Text
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.footnote,
                                        {
                                            color: colors.onPrimarySoft,
                                            fontWeight: '600',
                                        },
                                    ]}
                                >
                                    {target.host} · {t('auth.change')}
                                </Text>
                            </Pressable>
                        ) : null}
                    </View>

                    {step.kind === 'credentials' ? (
                        <View style={{ gap: spacing.lg }}>
                            <AuthField
                                testID="sign-in-email"
                                label={t('auth.email')}
                                placeholder={t('auth.emailPlaceholder')}
                                icon={<Mail color={muted} size={iconSize} />}
                                value={email}
                                onChangeText={(v) => {
                                    setEmail(v);
                                    setError(null);
                                }}
                                autoCapitalize="none"
                                autoCorrect={false}
                                autoComplete="email"
                                textContentType="username"
                                keyboardType="email-address"
                                returnKeyType="next"
                                submitBehavior="submit"
                                onSubmitEditing={() =>
                                    passwordRef.current?.focus()
                                }
                            />
                            <View style={{ gap: spacing.sm }}>
                                <AuthField
                                    ref={passwordRef}
                                    testID="sign-in-password"
                                    label={t('auth.password')}
                                    placeholder="••••••••"
                                    icon={
                                        <Lock color={muted} size={iconSize} />
                                    }
                                    trailing={
                                        <Pressable
                                            testID="sign-in-show-password"
                                            accessibilityRole="button"
                                            accessibilityLabel={
                                                showPassword
                                                    ? t('auth.hidePassword')
                                                    : t('auth.showPassword')
                                            }
                                            hitSlop={12}
                                            onPress={() =>
                                                setShowPassword((v) => !v)
                                            }
                                        >
                                            {showPassword ? (
                                                <EyeOff
                                                    color={muted}
                                                    size={20}
                                                />
                                            ) : (
                                                <Eye color={muted} size={20} />
                                            )}
                                        </Pressable>
                                    }
                                    value={password}
                                    onChangeText={(v) => {
                                        setPassword(v);
                                        setError(null);
                                    }}
                                    secureTextEntry={!showPassword}
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    autoComplete="current-password"
                                    textContentType="password"
                                    returnKeyType="go"
                                    onSubmitEditing={submitPassword}
                                    error={error}
                                />
                                {caps.data?.password_reset ? (
                                    <AuthLink
                                        testID="sign-in-forgot"
                                        align="flex-end"
                                        label={t('auth.forgot')}
                                        onPress={() =>
                                            void WebBrowser.openBrowserAsync(
                                                `${target.origin}/forgot-password`,
                                            )
                                        }
                                    />
                                ) : null}
                            </View>
                            <View style={{ marginTop: spacing.sm }}>
                                <AuthButton
                                    testID="sign-in-submit"
                                    label={t('auth.signIn')}
                                    loading={busy}
                                    disabled={!canSubmit}
                                    onPress={submitPassword}
                                />
                            </View>
                            {showApple || showGoogle ? (
                                <AuthDivider label={t('auth.or')} />
                            ) : null}
                            {showApple ? (
                                <AppleSignInButton
                                    disabled={busy}
                                    getNonce={() =>
                                        auth.socialNonce(target, 'apple')
                                    }
                                    onAnswer={(answer) =>
                                        handle(() =>
                                            auth.signInWithApple(
                                                target,
                                                answer,
                                            ),
                                        )
                                    }
                                    onError={(err) =>
                                        setError(errorMessage(t, err))
                                    }
                                />
                            ) : null}
                            {showGoogle ? (
                                <GoogleSignInButton
                                    webClientId={
                                        caps.data?.google.web_client_id ?? null
                                    }
                                    disabled={busy}
                                    getNonce={() =>
                                        auth.socialNonce(target, 'google')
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
                            ) : null}
                        </View>
                    ) : (
                        <View style={{ gap: spacing.lg }}>
                            <AuthField
                                key={step.recovery ? 'recovery' : 'code'}
                                testID="sign-in-code"
                                label={
                                    step.recovery
                                        ? t('auth.mfaRecovery')
                                        : t('auth.mfaCode')
                                }
                                icon={
                                    <KeyRound color={muted} size={iconSize} />
                                }
                                value={code}
                                onChangeText={(v) => {
                                    setCode(v);
                                    setError(null);
                                }}
                                keyboardType={
                                    step.recovery ? 'default' : 'number-pad'
                                }
                                autoCapitalize="none"
                                autoCorrect={false}
                                autoComplete={
                                    step.recovery ? 'off' : 'one-time-code'
                                }
                                textContentType={
                                    step.recovery ? 'none' : 'oneTimeCode'
                                }
                                maxLength={step.recovery ? 11 : 6}
                                style={
                                    step.recovery
                                        ? undefined
                                        : { letterSpacing: 6, fontSize: 20 }
                                }
                                error={error}
                                autoFocus
                                returnKeyType="go"
                                onSubmitEditing={submitMfa}
                            />
                            <AuthButton
                                testID="sign-in-verify"
                                label={t('auth.verify')}
                                loading={busy}
                                disabled={!codeOk}
                                onPress={submitMfa}
                            />
                            <View
                                style={{
                                    gap: spacing.md,
                                    marginTop: spacing.xs,
                                }}
                            >
                                <AuthLink
                                    testID="sign-in-recovery"
                                    label={
                                        step.recovery
                                            ? t('auth.useCode')
                                            : t('auth.useRecovery')
                                    }
                                    onPress={() => {
                                        setCode('');
                                        setError(null);
                                        setStep({
                                            ...step,
                                            recovery: !step.recovery,
                                        });
                                    }}
                                />
                                <AuthLink
                                    testID="sign-in-start-over"
                                    label={t('auth.startOver')}
                                    onPress={() => {
                                        setCode('');
                                        setError(null);
                                        setStep({ kind: 'credentials' });
                                    }}
                                />
                            </View>
                        </View>
                    )}

                    {/* Own address, kept out of the way at the bottom. */}
                    {step.kind === 'credentials' && shared ? (
                        <View
                            style={{
                                flexGrow: 1,
                                justifyContent: 'flex-end',
                                alignItems: 'center',
                                gap: 4,
                                marginTop: spacing.xxl,
                            }}
                        >
                            <Text
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.footnote,
                                    { color: muted, textAlign: 'center' },
                                ]}
                            >
                                {t('auth.ownDomainHint')}
                            </Text>
                            <AuthLink
                                testID="sign-in-other"
                                label={t('auth.ownDomain')}
                                onPress={() => router.push('/workspace/add')}
                            />
                        </View>
                    ) : null}
                </View>
            </KeyboardAwareScrollView>
        </View>
    );
}
