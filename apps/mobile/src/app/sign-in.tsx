import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import {
    Eye,
    EyeOff,
    Fingerprint,
    KeyRound,
    Lock,
    Mail,
    Server,
} from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View, type TextInputInstance } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/error-message';
import { ApiError } from '@/api/errors';
import { parseWorkspaceHost } from '@/api/host';
import { AppleSignInButton } from '@/auth/apple-button';
import { offersApple, offersGoogle } from '@/auth/google';
import { GoogleSignInButton } from '@/auth/google-button';
import { resendWait } from '@/auth/email-code';
import { offersPasskeys } from '@/auth/passkey';
import {
    fetchCapabilities,
    useAuthActions,
    type EmailCodeChallenge,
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
    | { kind: 'mfa'; mfaToken: string; recovery: boolean }
    | { kind: 'email'; challenge: EmailCodeChallenge; wait: number };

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
    const [resending, setResending] = useState(false);
    const passwordRef = useRef<TextInputInstance>(null);

    if (!target) return null;
    const workspace = caps.data?.workspace ?? null;
    const showApple = offersApple(caps.data);
    const showGoogle = offersGoogle(caps.data);
    const showPasskey = offersPasskeys(caps.data);
    const opens = workspace?.id ?? linkedWorkspace(params.workspace);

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

    // The step after a password; `wait`: seconds until "send again".
    const askEmailCode = (challenge: EmailCodeChallenge) =>
        setStep({ kind: 'email', challenge, wait: resendWait(challenge) });

    /** Null: the person closed the system's sheet, which is no error. */
    const handle = async (
        run: () => Promise<SignInOutcome | Workspace | null>,
    ) => {
        setBusy(true);
        setError(null);
        try {
            const out = await run();
            if (!out) return;
            if ('kind' in out) {
                if (out.kind === 'email-code') {
                    setCode('');
                    askEmailCode(out.challenge);
                } else if (out.kind === 'mfa')
                    setStep({
                        kind: 'mfa',
                        mfaToken: out.mfaToken,
                        recovery: false,
                    });
                else done(out.workspace);
            } else done(out);
        } catch (err) {
            setError(errorMessage(t, err));
            // The attempt is over: back to the password.
            if (err instanceof ApiError && err.code === 'EMAIL_SIGN_IN_EXPIRED')
                startOver(true);
        } finally {
            setBusy(false);
        }
    };
    const startOver = (keepError = false) => {
        setCode('');
        if (!keepError) setError(null);
        setStep({ kind: 'credentials' });
    };

    const canSubmit = Boolean(email.trim()) && Boolean(password);
    const submitPassword = () => {
        if (!canSubmit || busy) return;
        void handle(() =>
            auth.signInWithPassword(target, email, password, opens),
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

    const emailCode = code.replace(/\D/g, '');
    const submitEmailCode = () => {
        if (step.kind !== 'email' || emailCode.length !== 6 || busy) return;
        void handle(() =>
            auth.completeEmailCode(target, step.challenge.token, emailCode),
        );
    };
    const resend = async () => {
        if (step.kind !== 'email' || resending || busy) return;
        setResending(true);
        setError(null);
        try {
            const next = await auth.resendEmailCode(
                target,
                step.challenge.token,
            );
            setCode('');
            askEmailCode(next);
            if (next.sent) toast.show(t('auth.emailCode.resent'), 'success');
        } catch (err) {
            setError(errorMessage(t, err));
            if (err instanceof ApiError && err.code === 'EMAIL_SIGN_IN_EXPIRED')
                startOver(true);
        } finally {
            setResending(false);
        }
    };

    const muted = colors.textMuted;
    const iconSize = 18;

    const title =
        step.kind === 'mfa'
            ? t('auth.mfaTitle')
            : step.kind === 'email'
              ? t(
                    step.challenge.sent
                        ? 'auth.emailCode.title'
                        : 'auth.emailCode.notSentTitle',
                )
              : workspace && !shared
                ? t('auth.signInTo', { host: workspace.name })
                : t('auth.signInHeadline');
    const body =
        step.kind === 'mfa'
            ? step.recovery
                ? t('auth.mfaRecoveryBody')
                : t('auth.mfaBody')
            : step.kind === 'email'
              ? step.challenge.sent
                  ? t('auth.emailCode.sentTo', { email: email.trim() })
                  : t('auth.emailCode.notSent')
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
                            {showPasskey ? (
                                <>
                                    <AuthButton
                                        testID="sign-in-passkey"
                                        label={t('auth.passkey')}
                                        icon={
                                            <Fingerprint
                                                color={colors.text}
                                                size={20}
                                            />
                                        }
                                        variant="secondary"
                                        disabled={busy}
                                        onPress={() =>
                                            void handle(() =>
                                                auth.signInWithPasskey(
                                                    target,
                                                    opens,
                                                ),
                                            )
                                        }
                                    />
                                    <AuthDivider label={t('auth.or')} />
                                </>
                            ) : null}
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
                    ) : step.kind === 'email' ? (
                        <EmailCodeStep
                            key={`${step.challenge.token}:${step.challenge.resend_at}`}
                            sent={step.challenge.sent}
                            wait={step.wait}
                            code={code}
                            onCode={(v) => {
                                setCode(v.replace(/\D/g, '').slice(0, 6));
                                setError(null);
                            }}
                            error={error}
                            busy={busy}
                            resending={resending}
                            onSubmit={submitEmailCode}
                            onResend={() => void resend()}
                            onBack={() => startOver()}
                        />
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
                                    onPress={() => startOver()}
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

/**
 * The code sent by e-mail on a new device (docs/SIGN_IN.md). The system
 * offers the code from the Mail app above the keyboard; pasting one with
 * spaces works too.
 */
function EmailCodeStep({
    sent,
    wait,
    code,
    onCode,
    error,
    busy,
    resending,
    onSubmit,
    onResend,
    onBack,
}: {
    /** False when the e-mail could not be handed over. */
    sent: boolean;
    /** Seconds until it may be sent again. */
    wait: number;
    code: string;
    onCode: (v: string) => void;
    error: string | null;
    busy: boolean;
    resending: boolean;
    onSubmit: () => void;
    onResend: () => void;
    onBack: () => void;
}) {
    const t = useT();
    const { colors, spacing } = useTheme();
    const [left, setLeft] = useState(wait);
    useEffect(() => {
        if (wait <= 0) return;
        const until = Date.now() + wait * 1000;
        const timer = setInterval(() => {
            const s = Math.max(0, Math.ceil((until - Date.now()) / 1000));
            setLeft(s);
            if (s === 0) clearInterval(timer);
        }, 1000);
        return () => clearInterval(timer);
    }, [wait]);
    return (
        <View style={{ gap: spacing.lg }}>
            {sent ? (
                <>
                    <AuthField
                        testID="sign-in-email-code"
                        label={t('auth.emailCode.label')}
                        icon={<Mail color={colors.textMuted} size={18} />}
                        value={code}
                        onChangeText={onCode}
                        keyboardType="number-pad"
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="one-time-code"
                        textContentType="oneTimeCode"
                        // Room for a pasted "123 456"; onCode keeps six digits.
                        maxLength={12}
                        style={{ letterSpacing: 6, fontSize: 20 }}
                        error={error}
                        autoFocus
                        returnKeyType="go"
                        onSubmitEditing={onSubmit}
                    />
                    <AuthButton
                        testID="sign-in-email-code-submit"
                        label={t('auth.signIn')}
                        loading={busy}
                        disabled={code.length !== 6}
                        onPress={onSubmit}
                    />
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted, textAlign: 'center' },
                        ]}
                    >
                        {t('auth.emailCode.spam')}
                    </Text>
                </>
            ) : error ? (
                <Text
                    accessibilityRole="alert"
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.footnote,
                        { color: colors.danger, textAlign: 'center' },
                    ]}
                >
                    {error}
                </Text>
            ) : null}
            <AuthButton
                testID="sign-in-email-code-resend"
                variant="secondary"
                label={
                    left > 0
                        ? t('auth.emailCode.resendIn', { seconds: left })
                        : t('auth.emailCode.resend')
                }
                loading={resending}
                disabled={left > 0 || busy}
                onPress={onResend}
            />
            <AuthLink
                testID="sign-in-start-over"
                label={t('auth.emailCode.back')}
                onPress={onBack}
            />
        </View>
    );
}
