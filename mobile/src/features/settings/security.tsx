import { useRouter } from 'expo-router';
import {
    KeyRound,
    MonitorSmartphone,
    ShieldAlert,
    ShieldCheck,
} from 'lucide-react-native';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import {
    Badge,
    Banner,
    Button,
    Card,
    ErrorState,
    ListRow,
    LoadingState,
    Screen,
    Section,
    Text,
} from '@/ui';
import { useActiveWorkspace } from '@/workspace/workspaces';

import { openWeb, useBack, useContentStyle } from './common';

/**
 * Two-factor authentication status and the way to devices and sessions.
 * Setting up or changing 2FA (and its recovery codes) stays in the web
 * panel, where the authenticator QR code can be scanned.
 */
export function SecurityScreen() {
    const t = useT();
    const router = useRouter();
    const back = useBack();
    const ws = useActiveWorkspace();
    const me = useMe();
    const content = useContentStyle();
    const { colors, spacing } = useTheme();

    if (me.isPending)
        return (
            <Screen title={t('settings.security')} onBack={back}>
                <LoadingState />
            </Screen>
        );
    if (!me.data)
        return (
            <Screen title={t('settings.security')} onBack={back}>
                <ErrorState
                    body={errorMessage(t, me.error)}
                    onRetry={() => void me.refetch()}
                />
            </Screen>
        );
    const on = me.data.user.mfa_enabled;
    const required = me.data.mfa_required;
    const Icon = on ? ShieldCheck : ShieldAlert;
    return (
        <Screen
            title={t('settings.security')}
            onBack={back}
            testID="settings-security-screen"
            contentContainerStyle={content}
        >
            <View style={{ padding: spacing.lg, gap: spacing.md }}>
                {required && !on ? (
                    <Banner
                        tone="warning"
                        icon={ShieldAlert}
                        title={t('settings.twoFactorRequired')}
                    />
                ) : null}
                <Card testID="security-2fa">
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.md,
                        }}
                    >
                        <Icon
                            color={on ? colors.success : colors.warning}
                            size={28}
                        />
                        <View style={{ flex: 1, gap: 2 }}>
                            <Text variant="heading">
                                {t('settings.twoFactor')}
                            </Text>
                        </View>
                        <Badge
                            tone={on ? 'success' : 'warning'}
                            label={
                                on
                                    ? t('settings.twoFactorOn')
                                    : t('settings.twoFactorOff')
                            }
                        />
                    </View>
                    <Text color="textMuted">
                        {on
                            ? t('settings.twoFactorOnBody')
                            : t('settings.twoFactorOffBody')}
                    </Text>
                    <Button
                        testID="security-2fa-web"
                        label={
                            on
                                ? t('settings.twoFactorManage')
                                : t('settings.twoFactorSetUp')
                        }
                        variant={on ? 'secondary' : 'primary'}
                        onPress={() => void openWeb(ws, '/account/security')}
                    />
                </Card>
            </View>
            <Section>
                <ListRow
                    title={t('settings.password')}
                    subtitle={t('settings.passwordBody')}
                    leading={<KeyRound color={colors.primary} size={20} />}
                    onPress={() => void openWeb(ws, '/account/security')}
                />
                <ListRow
                    testID="security-devices"
                    title={t('settings.devices')}
                    subtitle={t('settings.devicesHint')}
                    leading={
                        <MonitorSmartphone color={colors.primary} size={20} />
                    }
                    chevron
                    onPress={() => router.push('/settings/devices' as never)}
                />
            </Section>
        </Screen>
    );
}
