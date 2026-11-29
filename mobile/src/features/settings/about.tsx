import * as Application from 'expo-application';
import * as Updates from 'expo-updates';
import { RefreshCw } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { Banner, Button, MessoraLogo, Screen, Section, Text } from '@/ui';

import { InfoRow, useBack, useContentStyle } from './common';

type Check = 'idle' | 'checking' | 'current' | 'ready' | 'failed';

/**
 * Version, native build, the OTA runtime (= native fingerprint) and
 * channel, and the update that is running. Updates can be checked by hand;
 * a downloaded one starts after a restart.
 */
export function AboutScreen() {
    const t = useT();
    const back = useBack();
    const content = useContentStyle();
    const { spacing } = useTheme();
    const [check, setCheck] = useState<Check>('idle');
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
        <Screen
            title={t('settings.about')}
            onBack={back}
            testID="settings-about-screen"
            contentContainerStyle={content}
        >
            <View
                style={{
                    alignItems: 'center',
                    padding: spacing.xl,
                    gap: spacing.sm,
                }}
            >
                <MessoraLogo />
                <Text color="textMuted">{t('settings.licenses')}</Text>
            </View>
            <Section>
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
            </Section>
            <View style={{ padding: spacing.lg, gap: spacing.md }}>
                {!enabled ? (
                    <Text variant="caption" color="textMuted">
                        {t('settings.updatesDisabled')}
                    </Text>
                ) : null}
                {check === 'current' ? (
                    <Banner tone="success" title={t('settings.upToDate')} />
                ) : check === 'failed' ? (
                    <Banner tone="danger" title={t('settings.updateFailed')} />
                ) : check === 'ready' ? (
                    <Banner
                        tone="info"
                        title={t('settings.updateReady')}
                        action={
                            <Button
                                testID="about-restart"
                                label={t('settings.restart')}
                                onPress={() => void Updates.reloadAsync()}
                            />
                        }
                    />
                ) : null}
                <Button
                    testID="about-check"
                    label={
                        check === 'checking'
                            ? t('settings.checking')
                            : t('settings.checkUpdates')
                    }
                    icon={RefreshCw}
                    variant="secondary"
                    block
                    loading={check === 'checking'}
                    disabled={!enabled}
                    onPress={run}
                />
            </View>
        </Screen>
    );
}
