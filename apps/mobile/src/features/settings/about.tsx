import { RNHostView } from '@expo/ui';
import * as Application from 'expo-application';
import * as Updates from 'expo-updates';
import * as WebBrowser from 'expo-web-browser';
import {
    CircleAlert,
    CircleCheck,
    Download,
    ExternalLink,
    RefreshCw,
} from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useMe } from '@/api/use-api';
import { useI18n } from '@/i18n/i18n';
import {
    Form,
    FormItem,
    FormSection,
    MAX_FONT_SCALE,
    systemType,
} from '@/ui/kit';
import { MessoraMark } from '@/ui/logo';

import { InfoRow, SettingsPage } from './common';
import { legalLinksFor, siteLegalLinks } from './region';

type Check = 'idle' | 'checking' | 'current' | 'ready' | 'failed';

/**
 * Version, native build, the OTA runtime (= native fingerprint) and
 * channel, and the update that is running. Updates can be checked by hand;
 * a downloaded one starts after a restart.
 */
export function AboutScreen() {
    const { t, locale } = useI18n();
    const { colors } = useTheme();
    const me = useMe();
    const [check, setCheck] = useState<Check>('idle');
    // The legal pages of the person's region (Türkiye adds KVKK).
    const legal = legalLinksFor(me.data?.user.country, siteLegalLinks(locale));
    const enabled = Updates.isEnabled && !__DEV__;

    const run = () => {
        setCheck('checking');
        Updates.checkForUpdateAsync()
            .then(async (r) => {
                if (!r.isAvailable) return setCheck('current');
                const f = await Updates.fetchUpdateAsync();
                setCheck(f.isNew ? 'ready' : 'current');
            })
            .catch(() => setCheck('failed'));
    };

    return (
        <SettingsPage
            title={t('settings.about')}
            testID="settings-about-screen"
        >
            <Form>
                <FormSection>
                    <RNHostView matchContents={{ vertical: true }}>
                        <View
                            style={{
                                alignItems: 'center',
                                gap: 8,
                                paddingVertical: 16,
                            }}
                        >
                            <MessoraMark size={64} title="Messora" />
                            <Text
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.title,
                                    { color: colors.text },
                                ]}
                            >
                                {t('common.appName')}
                            </Text>
                            <Text
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.footnote,
                                    {
                                        color: colors.textMuted,
                                        textAlign: 'center',
                                    },
                                ]}
                            >
                                {t('settings.licenses')}
                            </Text>
                        </View>
                    </RNHostView>
                </FormSection>
                <FormSection>
                    <InfoRow
                        testID="about-version"
                        label={t('settings.version', { version: '' }).trim()}
                        value={Application.nativeApplicationVersion ?? '–'}
                    />
                    <InfoRow
                        label={t('settings.build', { build: '' }).trim()}
                        value={Application.nativeBuildVersion ?? '–'}
                    />
                    <InfoRow
                        testID="about-runtime"
                        label={t('settings.runtime', { runtime: '' }).trim()}
                        value={Updates.runtimeVersion ?? '–'}
                    />
                    <InfoRow
                        testID="about-channel"
                        label={t('settings.channel', { channel: '' }).trim()}
                        value={Updates.channel ?? '–'}
                    />
                    <InfoRow
                        label={t('settings.updateId', { id: '' }).trim()}
                        value={
                            Updates.isEmbeddedLaunch
                                ? t('settings.embedded')
                                : (Updates.updateId?.slice(0, 8) ?? '–')
                        }
                    />
                </FormSection>
                <FormSection title={t('settings.legal')}>
                    {legal.map((l) => (
                        <FormItem
                            key={l.kind}
                            testID={`about-legal-${l.kind}`}
                            title={t(`settings.legalLinks.${l.kind}`)}
                            trailing={
                                <ExternalLink
                                    color={colors.textMuted}
                                    size={16}
                                />
                            }
                            onPress={() =>
                                void WebBrowser.openBrowserAsync(l.href)
                            }
                        />
                    ))}
                </FormSection>
                <FormSection
                    footer={enabled ? undefined : t('settings.updatesDisabled')}
                >
                    {check === 'current' ? (
                        <FormItem
                            title={t('settings.upToDate')}
                            leading={
                                <CircleCheck color={colors.success} size={20} />
                            }
                        />
                    ) : check === 'failed' ? (
                        <FormItem
                            title={t('settings.updateFailed')}
                            leading={
                                <CircleAlert color={colors.danger} size={20} />
                            }
                        />
                    ) : check === 'ready' ? (
                        <FormItem
                            testID="about-restart"
                            title={t('settings.updateReady')}
                            subtitle={t('settings.restart')}
                            tone="accent"
                            leading={
                                <Download color={colors.primary} size={20} />
                            }
                            onPress={() => void Updates.reloadAsync()}
                        />
                    ) : null}
                    <FormItem
                        testID="about-check"
                        title={
                            check === 'checking'
                                ? t('settings.checking')
                                : t('settings.checkUpdates')
                        }
                        tone={enabled ? 'accent' : 'default'}
                        leading={
                            <RefreshCw
                                color={
                                    enabled ? colors.primary : colors.textMuted
                                }
                                size={20}
                            />
                        }
                        trailing={
                            check === 'checking' ? (
                                <ActivityIndicator color={colors.primary} />
                            ) : undefined
                        }
                        onPress={
                            enabled && check !== 'checking' ? run : undefined
                        }
                    />
                </FormSection>
            </Form>
        </SettingsPage>
    );
}
