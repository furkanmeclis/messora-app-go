import { useRouter } from 'expo-router';
import {
    Bell,
    Building2,
    Info,
    LogOut,
    MonitorSmartphone,
    ShieldCheck,
} from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, Platform } from 'react-native';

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
    Form,
    FormItem,
    FormPicker,
    FormSection,
    FormSwitch,
    useToast,
} from '@/ui/kit';
import { useActiveWorkspace } from '@/workspace/workspaces';

import { SettingsPage } from './common';

/**
 * Settings: the account, the app (appearance, language, lock), security,
 * the workspace as far as the role may see it, and signing out, as a
 * native grouped form. There is no billing here, by design.
 */
export function SettingsHome() {
    const t = useT();
    const router = useRouter();
    const toast = useToast();
    const ws = useActiveWorkspace();
    const me = useMe();
    const can = useCan();
    const { colors } = useTheme();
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

    const icon = (I: typeof Bell) => <I color={colors.primary} size={20} />;
    const busy = (kind: 'device' | 'all', color: string) =>
        leaving === kind ? <ActivityIndicator color={color} /> : undefined;
    return (
        <SettingsPage
            title={t('settings.title')}
            large={Platform.OS === 'ios'}
            testID="settings-screen"
        >
            <Form>
                <FormSection>
                    <FormItem
                        testID="settings-profile"
                        title={user?.name ?? ws.name}
                        // Android: the role on its own line, so a long
                        // email ellipsizes instead of breaking mid-word.
                        subtitle={[user?.email, me.data?.user.role.name]
                            .filter(Boolean)
                            .join(Platform.OS === 'android' ? '\n' : ' · ')}
                        leading={
                            <Avatar name={user?.name ?? ws.name} size={44} />
                        }
                        chevron
                        onPress={() =>
                            router.push('/settings/profile' as never)
                        }
                    />
                </FormSection>

                <FormSection title={t('settings.theme')}>
                    <FormPicker<ThemePreference>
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
                </FormSection>

                <FormSection title={t('settings.language')}>
                    <FormPicker<LocalePreference>
                        testID="settings-locale"
                        label={t('settings.language')}
                        value={preferences.locale}
                        onChange={(v) => setPreference('locale', v)}
                        options={languages}
                    />
                </FormSection>

                <FormSection
                    title={t('settings.appearance')}
                    footer={t('settings.hapticsHint')}
                >
                    <FormSwitch
                        testID="settings-haptics"
                        label={t('settings.haptics')}
                        value={preferences.haptics}
                        onValueChange={(v) => setPreference('haptics', v)}
                    />
                </FormSection>

                <FormSection
                    title={t('settings.appLock')}
                    footer={
                        support?.available
                            ? t('settings.appLockHint', { method })
                            : t('settings.appLockUnavailable')
                    }
                >
                    {support?.available ? (
                        <FormSwitch
                            testID="settings-app-lock"
                            label={t('settings.appLockTitle', { method })}
                            value={preferences.biometricLock}
                            onValueChange={toggleLock}
                        />
                    ) : (
                        <FormItem title={t('settings.appLockEnable')} />
                    )}
                </FormSection>

                <FormSection title={t('settings.account')}>
                    <FormItem
                        testID="settings-notifications"
                        title={t('notifications.preferences')}
                        leading={icon(Bell)}
                        chevron
                        onPress={() =>
                            router.push('/notifications/preferences' as never)
                        }
                    />
                    <FormItem
                        testID="settings-security"
                        title={t('settings.security')}
                        subtitle={t('settings.securityHint')}
                        leading={icon(ShieldCheck)}
                        chevron
                        onPress={() =>
                            router.push('/settings/security' as never)
                        }
                    />
                    <FormItem
                        testID="settings-devices"
                        title={t('settings.devices')}
                        subtitle={t('settings.devicesHint')}
                        leading={icon(MonitorSmartphone)}
                        chevron
                        onPress={() =>
                            router.push('/settings/devices' as never)
                        }
                    />
                    {can('settings.read') ? (
                        <FormItem
                            testID="settings-workspace"
                            title={t('settings.workspace')}
                            subtitle={t('settings.workspaceHint')}
                            leading={icon(Building2)}
                            chevron
                            onPress={() =>
                                router.push('/settings/workspace' as never)
                            }
                        />
                    ) : null}
                    <FormItem
                        testID="settings-about"
                        title={t('settings.about')}
                        subtitle={t('settings.aboutHint')}
                        leading={icon(Info)}
                        chevron
                        onPress={() => router.push('/settings/about' as never)}
                    />
                </FormSection>

                <FormSection
                    title={t('settings.signOutSection')}
                    footer={[ws.name, ws.host].join(' · ')}
                >
                    <FormItem
                        testID="settings-sign-out"
                        title={t('auth.signOutDevice')}
                        tone="accent"
                        leading={icon(LogOut)}
                        trailing={busy('device', colors.primary)}
                        onPress={leaving ? undefined : () => leave(false)}
                    />
                    <FormItem
                        testID="settings-sign-out-all"
                        title={t('auth.signOutAll')}
                        tone="destructive"
                        trailing={busy('all', colors.danger)}
                        onPress={leaving ? undefined : () => leave(true)}
                    />
                </FormSection>
            </Form>
        </SettingsPage>
    );
}
