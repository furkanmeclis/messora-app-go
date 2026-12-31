import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import {
    Bell,
    Building2,
    ExternalLink,
    FileLock2,
    Info,
    LogOut,
    Moon,
    MessageSquareHeart,
    MonitorSmartphone,
    ShieldCheck,
    Smartphone,
    Sun,
    type LucideIcon,
    UserRoundX,
    Star,
} from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, Platform, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan, useMe } from '@/api/use-api';
import {
    authenticate,
    biometricName,
    useBiometricSupport,
} from '@/auth/biometric';
import { useAuthActions } from '@/auth/use-auth';
import { useTheme } from '@/design/theme';
import {
    useFeedbackPermissions,
    useFeedbackState,
} from '@/features/feedback/api';
import { localeNames, locales } from '@/i18n/config';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    usePreferences,
    type LocalePreference,
    type ThemePreference,
} from '@/preferences/preferences';
import {
    Avatar,
    Form,
    FormChoice,
    FormItem,
    FormSection,
    FormSwitch,
    useToast,
} from '@/ui/kit';
import { openStoreReview } from '@/review/review';
import { useActiveWorkspace } from '@/workspace/workspaces';

import { privacyPolicyUrl, SettingsPage } from './common';
import { Flag, LanguageSheet } from './language-sheet';

const THEMES: {
    value: ThemePreference;
    label: MessageKey;
    icon: LucideIcon;
}[] = [
    { value: 'system', label: 'settings.themeSystem', icon: Smartphone },
    { value: 'light', label: 'settings.themeLight', icon: Sun },
    { value: 'dark', label: 'settings.themeDark', icon: Moon },
];

/**
 * Settings: the account, the app (appearance, language, lock), security,
 * the workspace as far as the role may see it, and signing out, as a
 * native grouped form. There is no billing here, by design.
 */
export function SettingsHome() {
    const { t, locale } = useI18n();
    const router = useRouter();
    const toast = useToast();
    const ws = useActiveWorkspace();
    const me = useMe();
    const can = useCan();
    const { colors } = useTheme();
    const { preferences, setPreference } = usePreferences();
    const support = useBiometricSupport();
    const { signOut, signOutEverywhere } = useAuthActions();
    // Off for everyone: only a permission given before keeps the row.
    const feedback = useFeedbackState().data?.enabled;
    const permissions = useFeedbackPermissions().data?.length;
    const [picking, setPicking] = useState(false);
    const [leaving, setLeaving] = useState<'device' | 'all' | null>(null);

    const user = me.data?.user ?? ws.user;
    const method = biometricName(t, support?.kind ?? 'other');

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

    const roleKey = me.data?.user.role.key;
    const role = roleKey && t(`team.roles.${roleKey}`);
    const icon = (I: LucideIcon) => (
        // As wide as a flag, so every title starts at the same place.
        <View style={{ width: 32, alignItems: 'center' }}>
            <I color={colors.primary} size={20} />
        </View>
    );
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
                        // The role on its own line: a long address leaves
                        // no room for it.
                        subtitle={[user?.email, role]
                            .filter(Boolean)
                            .join('\n')}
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
                    {THEMES.map((x) => (
                        <FormChoice
                            key={x.value}
                            testID={`settings-theme-${x.value}`}
                            title={t(x.label)}
                            leading={icon(x.icon)}
                            selected={preferences.theme === x.value}
                            onPress={() => setPreference('theme', x.value)}
                        />
                    ))}
                </FormSection>

                <FormSection title={t('settings.language')}>
                    <FormItem
                        testID="settings-locale"
                        title={
                            preferences.locale === 'system'
                                ? t('settings.languageSystem')
                                : localeNames[preferences.locale]
                        }
                        subtitle={
                            preferences.locale === 'system'
                                ? localeNames[locale]
                                : undefined
                        }
                        leading={<Flag code={locale} />}
                        chevron
                        onPress={() => setPicking(true)}
                    />
                </FormSection>

                <FormSection
                    title={t('settings.app')}
                    footer={
                        support?.available
                            ? t('settings.appLockHint', { method })
                            : t('settings.appLockUnavailable')
                    }
                >
                    <FormSwitch
                        testID="settings-haptics"
                        label={t('settings.haptics')}
                        value={preferences.haptics}
                        onValueChange={(v) => setPreference('haptics', v)}
                    />
                    <FormSwitch
                        testID="settings-app-lock"
                        label={
                            support?.available
                                ? t('settings.appLockTitle', { method })
                                : t('settings.appLock')
                        }
                        value={
                            Boolean(support?.available) &&
                            preferences.biometricLock
                        }
                        disabled={!support?.available}
                        onValueChange={toggleLock}
                    />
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
                    {feedback || permissions ? (
                        <FormItem
                            testID="settings-feedback"
                            title={t('feedback.settings.title')}
                            leading={icon(MessageSquareHeart)}
                            chevron
                            onPress={() =>
                                router.push('/settings/feedback' as never)
                            }
                        />
                    ) : null}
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
                </FormSection>

                <FormSection title={t('settings.about')}>
                    <FormItem
                        testID="settings-about"
                        title={t('settings.aboutApp')}
                        subtitle={t('settings.aboutHint')}
                        leading={icon(Info)}
                        chevron
                        onPress={() => router.push('/settings/about' as never)}
                    />
                    <FormItem
                        testID="settings-rate"
                        title={t('app.rate')}
                        subtitle={t('app.rateHint')}
                        leading={icon(Star)}
                        trailing={
                            <ExternalLink color={colors.textMuted} size={16} />
                        }
                        onPress={() =>
                            void openStoreReview().then((ok) => {
                                if (!ok)
                                    toast.show(
                                        t('app.openStoreFailed'),
                                        'error',
                                    );
                            })
                        }
                    />
                    <FormItem
                        testID="settings-privacy"
                        title={t('settings.privacy')}
                        leading={icon(FileLock2)}
                        trailing={
                            <ExternalLink color={colors.textMuted} size={16} />
                        }
                        onPress={() =>
                            void WebBrowser.openBrowserAsync(
                                privacyPolicyUrl(locale),
                            )
                        }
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
                        leading={
                            <View style={{ width: 32, alignItems: 'center' }}>
                                <LogOut color={colors.danger} size={20} />
                            </View>
                        }
                        trailing={busy('all', colors.danger)}
                        onPress={leaving ? undefined : () => leave(true)}
                    />
                </FormSection>

                <FormSection footer={t('settings.deletion.entryHint')}>
                    <FormItem
                        testID="settings-delete-account"
                        title={t('settings.deletion.entry')}
                        tone="destructive"
                        leading={
                            <View style={{ width: 32, alignItems: 'center' }}>
                                <UserRoundX color={colors.danger} size={20} />
                            </View>
                        }
                        chevron
                        onPress={() =>
                            router.push('/settings/delete-account' as never)
                        }
                    />
                </FormSection>
            </Form>
            <LanguageSheet<LocalePreference>
                visible={picking}
                title={t('settings.language')}
                value={preferences.locale}
                options={['system', ...locales]}
                onClose={() => setPicking(false)}
                onPick={(v) => setPreference('locale', v)}
            />
        </SettingsPage>
    );
}
