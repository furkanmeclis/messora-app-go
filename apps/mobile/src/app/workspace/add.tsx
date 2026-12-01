import { Stack, useRouter } from 'expo-router';
import { Globe } from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { useTheme } from '@/design/theme';
import { AuthButton, AuthField } from '@/features/auth/auth-ui';
import { useT } from '@/i18n/i18n';
import {
    HeaderTextButton,
    MAX_FONT_SCALE,
    systemType,
    useStackOptions,
} from '@/ui/kit';
import { verifyWorkspaceHost } from '@/workspace/verify';

/**
 * Signing in on a company's own address (a Messora subdomain or a custom
 * domain). Opened from the link at the bottom of the sign-in screen; the
 * shared address never needs this step.
 */
export default function AddWorkspace() {
    const t = useT();
    const router = useRouter();
    const stack = useStackOptions();
    const { colors, spacing } = useTheme();
    const [value, setValue] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const go = async () => {
        const input = value.trim();
        if (!input || busy) return;
        setBusy(true);
        setError(null);
        const res = await verifyWorkspaceHost(input);
        setBusy(false);
        if (!res.ok) {
            setError(
                res.reason === 'invalid'
                    ? t('workspace.hostInvalid')
                    : t('workspace.hostUnreachable', { host: input }),
            );
            return;
        }
        router.dismiss();
        router.replace({
            pathname: '/sign-in',
            params: { origin: res.host.origin },
        });
    };

    return (
        <View
            testID="workspace-add-screen"
            style={{ flex: 1, backgroundColor: colors.background }}
        >
            <Stack.Screen
                options={{
                    ...stack,
                    headerShown: true,
                    title: t('auth.ownDomain'),
                    headerLeft: () => (
                        <HeaderTextButton
                            testID="workspace-cancel"
                            label={t('common.cancel')}
                            onPress={() => router.back()}
                        />
                    ),
                }}
            />
            <KeyboardAwareScrollView
                bottomOffset={spacing.xl}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                    padding: spacing.xl,
                    gap: spacing.lg,
                    alignItems: 'center',
                }}
            >
                <View style={{ width: '100%', maxWidth: 420, gap: spacing.lg }}>
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            { color: colors.textMuted },
                        ]}
                    >
                        {t('workspace.addBody')}
                    </Text>
                    <AuthField
                        testID="workspace-host"
                        label={t('workspace.hostLabel')}
                        placeholder={t('workspace.hostPlaceholder')}
                        icon={<Globe color={colors.textMuted} size={18} />}
                        value={value}
                        onChangeText={(v) => {
                            setValue(v);
                            setError(null);
                        }}
                        error={error}
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="url"
                        textContentType="URL"
                        returnKeyType="go"
                        onSubmitEditing={() => void go()}
                        autoFocus
                    />
                    <AuthButton
                        testID="workspace-continue"
                        label={t('common.continue')}
                        loading={busy}
                        disabled={!value.trim()}
                        onPress={() => void go()}
                    />
                </View>
            </KeyboardAwareScrollView>
        </View>
    );
}
