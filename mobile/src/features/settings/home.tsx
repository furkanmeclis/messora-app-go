import { useRouter } from 'expo-router';
import {
    Bell,
    Building2,
    Check,
    Info,
    LogOut,
    MonitorSmartphone,
    ShieldCheck,
} from 'lucide-react-native';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan, useMe } from '@/api/use-api';
import {
    authenticate,
    biometricName,
    useBiometricSupport,
} from '@/auth/biometric';
import { useAuthActions } from '@/auth/use-auth';
import { useTheme } from '@/design/theme';
import { localeNames, locales } from '@/i18n/config';
import { useT } from '@/i18n/i18n';
import {
    usePreferences,
    type LocalePreference,
    type ThemePreference,
} from '@/preferences/preferences';
import {
    Avatar,
    Button,
    ListRow,
    Screen,
    Section,
    SegmentedControl,
    SwitchRow,
    Text,
    useToast,
} from '@/ui';
import { useActiveWorkspace } from '@/workspace/workspaces';

import { useContentStyle } from './common';

/**
 * Settings: the account, the app (appearance, language, lock), security,
 * the workspace as far as the role may see it, and signing out. There is
 * no billing here, by design.
 */
export function SettingsHome() {
    const t = useT();
    const router = useRouter();
    const toast = useToast();
    const ws = useActiveWorkspace();
    const me = useMe();
    const can = useCan();
    const { colors, spacing } = useTheme();
    const content = useContentStyle();
    const { preferences, setPreference } = usePreferences();
    const support = useBiometricSupport();
    const { signOut, signOutEverywhere } = useAuthActions();
    const [leaving, setLeaving] = useState<'device' | 'all' | null>(null);

    const user = me.data?.user ?? ws.user;
    const method = biometricName(t, support?.kind ?? 'other');
    const languages: { value: LocalePreference; label: string }[] = [
        { value: 'system', label: t('settings.languageSystem') },
        ...locales.map((l) => ({ value: l, label: localeNames[l] })),
    ];

    const toggleLock = (on: boolean) => {
        if (!on) return setPreference('biometricLock', false);
        authenticate(t('auth.unlockPrompt'), t('common.cancel'))
            .then((ok) => {
                if (ok) setPreference('biometricLock', true);
            })
            .catch(() => undefined);
    };

    const leave = (everywhere: boolean) =>
        Alert.alert(
            everywhere
                ? t('auth.signOutAllConfirm', { name: ws.name })
                : t('auth.signOutConfirm', { name: ws.name }),
            undefined,
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: everywhere ? t('auth.signOutAll') : t('auth.signOut'),
                    style: 'destructive',
                    onPress: () => {
                        setLeaving(everywhere ? 'all' : 'device');
                        (everywhere ? signOutEverywhere(ws) : signOut(ws))
                            .then(() =>
                                toast.show(
                                    t('auth.signedOutToast', { name: ws.name }),
                                    'success',
                                ),
                            )
                            .catch((err: unknown) =>
                                toast.show(errorMessage(t, err), 'error'),
                            )
                            .finally(() => setLeaving(null));
                    },
                },
            ],
        );

    const check = <Check color={colors.primary} size={18} />;
    return (
        <Screen
            title={t('settings.title')}
            testID="settings-screen"
            contentContainerStyle={content}
        >
            <Section>
                <ListRow
                    testID="settings-profile"
                    title={user?.name ?? ws.name}
                    subtitle={[user?.email, me.data?.user.role.name]
                        .filter(Boolean)
                        .join(' · ')}
                    leading={<Avatar name={user?.name ?? ws.name} size={44} />}
                    chevron
                    onPress={() => router.push('/settings/profile' as never)}
                />
            </Section>

            <Section title={t('settings.appearance')}>
                <View style={{ padding: spacing.md, gap: spacing.sm }}>
                    <Text variant="label" color="textMuted">
                        {t('settings.theme')}
                    </Text>
                    <SegmentedControl<ThemePreference>
                        testID="settings-theme"
                        label={t('settings.theme')}
                        value={preferences.theme}
                        onChange={(v) => setPreference('theme', v)}
                        options={[
                            {
                                value: 'system',
                                label: t('settings.themeSystem'),
                            },
                            { value: 'light', label: t('settings.themeLight') },
                            { value: 'dark', label: t('settings.themeDark') },
                        ]}
                    />
                </View>
                <SwitchRow
                    title={t('settings.haptics')}
                    subtitle={t('settings.hapticsHint')}
                    value={preferences.haptics}
                    onValueChange={(v) => setPreference('haptics', v)}
                />
            </Section>

            <Section title={t('settings.language')}>
                {languages.map((o) => (
                    <ListRow
                        key={o.value}
                        testID={`locale-${o.value}`}
                        title={o.label}
                        selected={preferences.locale === o.value}
                        trailing={preferences.locale === o.value ? check : null}
                        onPress={() => setPreference('locale', o.value)}
                    />
                ))}
            </Section>

            <Section title={t('settings.appLock')}>
                {support?.available ? (
                    <SwitchRow
                        testID="settings-app-lock"
                        title={t('settings.appLockTitle', { method })}
                        subtitle={t('settings.appLockHint', { method })}
                        value={preferences.biometricLock}
                        onValueChange={toggleLock}
                    />
                ) : (
                    <ListRow
                        title={t('settings.appLockEnable')}
                        subtitle={t('settings.appLockUnavailable')}
                    />
                )}
            </Section>

            <Section title={t('settings.account')}>
                <ListRow
                    testID="settings-notifications"
                    title={t('notifications.preferences')}
                    leading={<Bell color={colors.primary} size={20} />}
                    chevron
                    onPress={() =>
                        router.push('/notifications/preferences' as never)
                    }
                />
                <ListRow
                    testID="settings-security"
                    title={t('settings.security')}
                    subtitle={t('settings.securityHint')}
                    leading={<ShieldCheck color={colors.primary} size={20} />}
                    chevron
                    onPress={() => router.push('/settings/security' as never)}
                />
                <ListRow
                    testID="settings-devices"
                    title={t('settings.devices')}
                    subtitle={t('settings.devicesHint')}
                    leading={
                        <MonitorSmartphone color={colors.primary} size={20} />
                    }
                    chevron
                    onPress={() => router.push('/settings/devices' as never)}
                />
                {can('settings.read') ? (
                    <ListRow
                        testID="settings-workspace"
                        title={t('settings.workspace')}
                        subtitle={t('settings.workspaceHint')}
                        leading={<Building2 color={colors.primary} size={20} />}
                        chevron
                        onPress={() =>
                            router.push('/settings/workspace' as never)
                        }
                    />
                ) : null}
                <ListRow
                    testID="settings-about"
                    title={t('settings.about')}
                    subtitle={t('settings.aboutHint')}
                    leading={<Info color={colors.primary} size={20} />}
                    chevron
                    onPress={() => router.push('/settings/about' as never)}
                />
            </Section>

            <Section title={t('settings.signOutSection')}>
                <View style={{ padding: spacing.md, gap: spacing.sm }}>
                    <Text variant="caption" color="textMuted">
                        {[ws.name, ws.host].join(' · ')}
                    </Text>
                    <Button
                        testID="settings-sign-out"
                        label={t('auth.signOutDevice')}
                        icon={LogOut}
                        variant="secondary"
                        block
                        loading={leaving === 'device'}
                        disabled={leaving !== null}
                        onPress={() => leave(false)}
                    />
                    <Button
                        testID="settings-sign-out-all"
                        label={t('auth.signOutAll')}
                        variant="danger"
                        block
                        loading={leaving === 'all'}
                        disabled={leaving !== null}
                        onPress={() => leave(true)}
                    />
                </View>
            </Section>
        </Screen>
    );
}
