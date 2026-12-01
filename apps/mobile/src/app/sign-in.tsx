import { useQuery } from '@tanstack/react-query';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { RNHostView } from '@expo/ui';
import {
    ArrowLeftRight,
    Eye,
    EyeOff,
    KeyRound,
    RotateCcw,
} from 'lucide-react-native';
import { useMemo, useState, type ReactNode } from 'react';
import { Platform, Text, View } from 'react-native';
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
import { WorkspaceAvatar } from '@/navigation/workspace-switcher';
import {
    Form,
    FormItem,
    FormSection,
    FormTextField,
    MAX_FONT_SCALE,
    NativeButton,
    systemType,
    useToast,
} from '@/ui/kit';
import { MessoraMark } from '@/ui/logo';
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

    const icon = (I: typeof Eye) => <I color={colors.primary} size={18} />;
    const header = (
        <FormSection>
            <RNHostView matchContents>
                <View
                    style={{
                        alignItems: 'center',
                        gap: spacing.sm,
                        paddingVertical: spacing.lg,
                    }}
                >
                    {workspace ? (
                        <WorkspaceAvatar
                            ws={{
                                name: workspace.name,
                                logoUrl: workspace.logo_url,
                            }}
                            size={64}
                        />
                    ) : (
                        <MessoraMark size={64} title={t('common.appName')} />
                    )}
                    <Text
                        role="heading"
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.title,
                            { color: colors.text, textAlign: 'center' },
                        ]}
                    >
                        {step.kind === 'mfa'
                            ? t('auth.mfaTitle')
                            : t('auth.signInTo', {
                                  host: workspace?.name ?? target.host,
                              })}
                    </Text>
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            { color: colors.textMuted, textAlign: 'center' },
                        ]}
                    >
                        {step.kind === 'mfa'
                            ? step.recovery
                                ? t('auth.mfaRecoveryBody')
                                : t('auth.mfaBody')
                            : t('auth.signInBody')}
                    </Text>
                </View>
            </RNHostView>
        </FormSection>
    );

    /** Full-width native buttons in a form row of their own. */
    const action = (node: ReactNode) => (
        <FormSection>
            <RNHostView matchContents>
                <View style={{ gap: spacing.md, paddingVertical: spacing.xs }}>
                    {node}
                </View>
            </RNHostView>
        </FormSection>
    );

    return (
        <View
            testID="sign-in-screen"
            style={{
                flex: 1,
                backgroundColor: colors.background,
                // SwiftUI keeps the form out of the status bar itself.
                paddingTop: Platform.OS === 'android' ? insets.top : 0,
            }}
        >
            <Form>
                {header}
                {step.kind === 'credentials' ? (
                    <>
                        <FormSection>
                            <FormTextField
                                testID="sign-in-email"
                                label={t('auth.email')}
                                placeholder={t('auth.emailPlaceholder')}
                                value={email}
                                onChangeText={setEmail}
                                autoCapitalize="none"
                                autoCorrect={false}
                                autoComplete="email"
                                keyboardType="email-address"
                                returnKeyType="next"
                            />
                            <FormTextField
                                testID="sign-in-password"
                                label={t('auth.password')}
                                value={password}
                                onChangeText={setPassword}
                                secureTextEntry={!showPassword}
                                autoCapitalize="none"
                                autoCorrect={false}
                                autoComplete="current-password"
                                returnKeyType="go"
                                onSubmitEditing={() => void submitPassword()}
                                error={error}
                            />
                            <FormItem
                                testID="sign-in-show-password"
                                title={
                                    showPassword
                                        ? t('auth.hidePassword')
                                        : t('auth.showPassword')
                                }
                                tone="accent"
                                leading={icon(showPassword ? EyeOff : Eye)}
                                onPress={() => setShowPassword((v) => !v)}
                            />
                        </FormSection>
                        {action(
                            <>
                                <NativeButton
                                    testID="sign-in-submit"
                                    label={
                                        busy
                                            ? t('auth.signingIn')
                                            : t('auth.signIn')
                                    }
                                    block
                                    loading={busy}
                                    disabled={!email.trim() || !password}
                                    onPress={() => void submitPassword()}
                                />
                                {showGoogle ? (
                                    <>
                                        <Text
                                            maxFontSizeMultiplier={
                                                MAX_FONT_SCALE
                                            }
                                            style={[
                                                systemType.footnote,
                                                {
                                                    color: colors.textMuted,
                                                    textAlign: 'center',
                                                },
                                            ]}
                                        >
                                            {t('auth.or')}
                                        </Text>
                                        <GoogleSignInButton
                                            webClientId={
                                                caps.data?.google
                                                    .web_client_id ?? null
                                            }
                                            disabled={busy}
                                            getNonce={async () =>
                                                (await auth.googleNonce(target))
                                                    .nonce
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
                            </>,
                        )}
                        <FormSection>
                            {caps.data?.password_reset ? (
                                <FormItem
                                    testID="sign-in-forgot"
                                    title={t('auth.forgot')}
                                    tone="accent"
                                    leading={icon(KeyRound)}
                                    onPress={() =>
                                        void WebBrowser.openBrowserAsync(
                                            `${target.origin}/forgot-password`,
                                        )
                                    }
                                />
                            ) : null}
                            <FormItem
                                testID="sign-in-other"
                                title={t('auth.otherAddress')}
                                tone="accent"
                                leading={icon(ArrowLeftRight)}
                                onPress={() =>
                                    router.canGoBack()
                                        ? router.back()
                                        : router.replace('/workspace/add')
                                }
                            />
                        </FormSection>
                    </>
                ) : (
                    <>
                        <FormSection>
                            <FormTextField
                                key={step.recovery ? 'recovery' : 'code'}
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
                                autoCorrect={false}
                                autoComplete={
                                    step.recovery ? 'off' : 'one-time-code'
                                }
                                maxLength={step.recovery ? 11 : 6}
                                error={error}
                                autoFocus
                                returnKeyType="go"
                                onSubmitEditing={() => void submitMfa()}
                            />
                        </FormSection>
                        {action(
                            <NativeButton
                                testID="sign-in-verify"
                                label={t('auth.verify')}
                                block
                                loading={busy}
                                disabled={
                                    step.recovery
                                        ? code.trim().length < 10
                                        : code.replace(/\D/g, '').length !== 6
                                }
                                onPress={() => void submitMfa()}
                            />,
                        )}
                        <FormSection>
                            <FormItem
                                testID="sign-in-recovery"
                                title={
                                    step.recovery
                                        ? t('auth.useCode')
                                        : t('auth.useRecovery')
                                }
                                tone="accent"
                                leading={icon(KeyRound)}
                                onPress={() => {
                                    setCode('');
                                    setError(null);
                                    setStep({
                                        ...step,
                                        recovery: !step.recovery,
                                    });
                                }}
                            />
                            <FormItem
                                testID="sign-in-start-over"
                                title={t('auth.startOver')}
                                tone="accent"
                                leading={icon(RotateCcw)}
                                onPress={() => {
                                    setCode('');
                                    setError(null);
                                    setStep({ kind: 'credentials' });
                                }}
                            />
                        </FormSection>
                    </>
                )}
            </Form>
        </View>
    );
}
