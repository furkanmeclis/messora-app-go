import * as Application from 'expo-application';
import * as Updates from 'expo-updates';
import { Check } from 'lucide-react-native';
import { Switch } from 'react-native';

import { useTheme } from '@/design/theme';
import { localeNames, locales } from '@/i18n/config';
import { useT } from '@/i18n/i18n';
import {
    usePreferences,
    type LocalePreference,
    type ThemePreference,
} from '@/preferences/preferences';
import { ListRow, Screen, Section } from '@/ui';

export default function Settings() {
    const t = useT();
    const { colors } = useTheme();
    const { preferences, setPreference } = usePreferences();
    const themes: { value: ThemePreference; label: string }[] = [
        { value: 'system', label: t('settings.themeSystem') },
        { value: 'light', label: t('settings.themeLight') },
        { value: 'dark', label: t('settings.themeDark') },
    ];
    const languages: { value: LocalePreference; label: string }[] = [
        { value: 'system', label: t('settings.languageSystem') },
        ...locales.map((l) => ({ value: l, label: localeNames[l] })),
    ];
    const check = <Check color={colors.primary} size={18} />;
    return (
        <Screen title={t('settings.title')}>
            <Section title={t('settings.theme')}>
                {themes.map((o) => (
                    <ListRow
                        key={o.value}
                        testID={`theme-${o.value}`}
                        title={o.label}
                        selected={preferences.theme === o.value}
                        trailing={preferences.theme === o.value ? check : null}
                        onPress={() => setPreference('theme', o.value)}
                    />
                ))}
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
            <Section>
                <ListRow
                    title={t('settings.haptics')}
                    subtitle={t('settings.hapticsHint')}
                    trailing={
                        <Switch
                            accessibilityLabel={t('settings.haptics')}
                            value={preferences.haptics}
                            onValueChange={(v) => setPreference('haptics', v)}
                            trackColor={{
                                true: colors.primary,
                                false: colors.borderStrong,
                            }}
                        />
                    }
                />
            </Section>
            <Section title={t('settings.about')}>
                <ListRow
                    title={t('settings.version', {
                        version: `${Application.nativeApplicationVersion ?? '–'} (${Application.nativeBuildVersion ?? '–'})`,
                    })}
                    subtitle={[
                        t('settings.runtime', {
                            runtime: Updates.runtimeVersion ?? '–',
                        }),
                        t('settings.channel', {
                            channel: Updates.channel ?? '–',
                        }),
                        Updates.isEmbeddedLaunch
                            ? t('settings.embedded')
                            : (Updates.updateId ?? ''),
                    ].join(' · ')}
                />
            </Section>
        </Screen>
    );
}
