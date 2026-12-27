import { useRouter } from 'expo-router';
import {
    ExternalLink,
    KeyRound,
    MonitorSmartphone,
    ShieldAlert,
    ShieldCheck,
} from 'lucide-react-native';

import { errorMessage } from '@/api/error-message';
import { useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { Form, FormItem, FormSection, StateView } from '@/ui/kit';
import { useActiveWorkspace } from '@/workspace/workspaces';

import { openWeb, SettingsPage } from './common';
import { usePasskeySettings } from './passkeys';

/**
 * Two-factor authentication status, passkeys, and the way to devices and sessions.
 * Setting up or changing 2FA (and its recovery codes) stays in the web
 * panel, where the authenticator QR code can be scanned.
 */
export function SecurityScreen() {
    const t = useT();
    const router = useRouter();
    const ws = useActiveWorkspace();
    const me = useMe();
    const { colors } = useTheme();
    const passkeys = usePasskeySettings(me.data?.user.mfa_enabled ?? false);

    if (!me.data)
        return (
            <SettingsPage title={t('settings.security')}>
                {me.isPending ? (
                    <StateView kind="loading" />
                ) : (
                    <StateView
                        kind="error"
                        body={errorMessage(t, me.error)}
                        onRetry={() => void me.refetch()}
                    />
                )}
            </SettingsPage>
        );
    const on = me.data.user.mfa_enabled;
    const required = me.data.mfa_required;
    const Icon = on ? ShieldCheck : ShieldAlert;
    return (
        <SettingsPage
            title={t('settings.security')}
            testID="settings-security-screen"
        >
            <Form>
                {required && !on ? (
                    <FormSection>
                        <FormItem
                            testID="security-2fa-required"
                            title={t('settings.twoFactorRequired')}
                            leading={
                                <ShieldAlert color={colors.warning} size={20} />
                            }
                        />
                    </FormSection>
                ) : null}
                <FormSection
                    footer={
                        on
                            ? t('settings.twoFactorOnBody')
                            : t('settings.twoFactorOffBody')
                    }
                >
                    <FormItem
                        testID="security-2fa"
                        title={t('settings.twoFactor')}
                        leading={
                            <Icon
                                color={on ? colors.success : colors.warning}
                                size={22}
                            />
                        }
                        trailing={
                            on
                                ? t('settings.twoFactorOn')
                                : t('settings.twoFactorOff')
                        }
                    />
                    <FormItem
                        testID="security-2fa-web"
                        title={
                            on
                                ? t('settings.twoFactorManage')
                                : t('settings.twoFactorSetUp')
                        }
                        tone="accent"
                        leading={
                            <ExternalLink color={colors.primary} size={18} />
                        }
                        onPress={() => void openWeb(ws, '/account/security')}
                    />
                </FormSection>
                {passkeys.section}
                <FormSection>
                    <FormItem
                        title={t('settings.password')}
                        subtitle={t('settings.passwordBody')}
                        leading={<KeyRound color={colors.primary} size={20} />}
                        onPress={() => void openWeb(ws, '/account/security')}
                    />
                    <FormItem
                        testID="security-devices"
                        title={t('settings.devices')}
                        subtitle={t('settings.devicesHint')}
                        leading={
                            <MonitorSmartphone
                                color={colors.primary}
                                size={20}
                            />
                        }
                        chevron
                        onPress={() =>
                            router.push('/settings/devices' as never)
                        }
                    />
                </FormSection>
            </Form>
            {passkeys.sheets}
        </SettingsPage>
    );
}
