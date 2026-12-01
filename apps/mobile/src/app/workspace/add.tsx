import { RNHostView } from '@expo/ui';
import { Stack, useRouter } from 'expo-router';
import { Building2, Server } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { config } from '@/config';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import {
    Form,
    FormItem,
    FormSection,
    FormTextField,
    HeaderTextButton,
    MAX_FONT_SCALE,
    systemType,
    useStackOptions,
} from '@/ui/kit';
import { MessoraMark } from '@/ui/logo';
import { verifyWorkspaceHost } from '@/workspace/verify';

/**
 * Step one of signing in: where the workspace lives, as a modal with a
 * native header (Cancel, and Continue for a typed address). The shared
 * app host is one tap; a company address, custom domain or staging server
 * is typed.
 */
export default function AddWorkspace() {
    const t = useT();
    const router = useRouter();
    const stack = useStackOptions();
    const { colors, spacing } = useTheme();
    const [custom, setCustom] = useState(false);
    const [value, setValue] = useState('');
    // The address field keeps its own text; a new key starts it again.
    const [fieldKey, setFieldKey] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);

    const go = async (input: string) => {
        setBusy(input);
        setError(null);
        const res = await verifyWorkspaceHost(input);
        setBusy(null);
        if (!res.ok) {
            setError(
                res.reason === 'invalid'
                    ? t('workspace.hostInvalid')
                    : t('workspace.hostUnreachable', { host: input.trim() }),
            );
            if (!custom) {
                setCustom(true);
                setValue(input);
                setFieldKey((k) => k + 1);
            }
            return;
        }
        router.push({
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
                    title: t('workspace.addTitle'),
                    headerLeft: () => (
                        <HeaderTextButton
                            testID="workspace-cancel"
                            label={t('common.cancel')}
                            onPress={() => router.back()}
                        />
                    ),
                    headerRight: custom
                        ? () => (
                              <HeaderTextButton
                                  testID="workspace-continue"
                                  label={t('common.continue')}
                                  prominent
                                  disabled={!value.trim()}
                                  loading={Boolean(busy) && busy === value}
                                  onPress={() => void go(value)}
                              />
                          )
                        : undefined,
                }}
            />
            <Form>
                <FormSection>
                    <RNHostView matchContents>
                        <View
                            style={{
                                alignItems: 'center',
                                gap: spacing.sm,
                                paddingVertical: spacing.md,
                            }}
                        >
                            <MessoraMark
                                size={56}
                                title={t('common.appName')}
                            />
                            <Text
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.subhead,
                                    {
                                        color: colors.textMuted,
                                        textAlign: 'center',
                                    },
                                ]}
                            >
                                {t('workspace.addBody')}
                            </Text>
                        </View>
                    </RNHostView>
                </FormSection>
                <FormSection footer={!custom && error ? error : undefined}>
                    <FormItem
                        testID="workspace-shared"
                        title={t('auth.sharedHost', {
                            host: config.defaultHost,
                        })}
                        subtitle={t('auth.sharedHostHint', {
                            host: config.defaultHost,
                        })}
                        leading={<Building2 color={colors.primary} size={22} />}
                        trailing={
                            busy === config.defaultHost ? (
                                <ActivityIndicator
                                    color={colors.primary}
                                    accessibilityLabel={t('workspace.checking')}
                                />
                            ) : undefined
                        }
                        chevron={busy !== config.defaultHost}
                        onPress={() => void go(config.defaultHost)}
                    />
                    <FormItem
                        testID="workspace-custom"
                        title={t('auth.otherAddress')}
                        subtitle={t('auth.advancedHint')}
                        tone={custom ? 'accent' : 'default'}
                        leading={
                            <Server
                                color={
                                    custom ? colors.primary : colors.textMuted
                                }
                                size={22}
                            />
                        }
                        onPress={() => setCustom(true)}
                    />
                </FormSection>
                {custom ? (
                    <FormSection>
                        <FormTextField
                            key={fieldKey}
                            testID="workspace-host"
                            label={t('workspace.hostLabel')}
                            placeholder={t('workspace.hostPlaceholder')}
                            value={value}
                            onChangeText={setValue}
                            error={error}
                            autoCapitalize="none"
                            autoCorrect={false}
                            keyboardType="url"
                            returnKeyType="go"
                            onSubmitEditing={(text) => void go(text)}
                            autoFocus
                        />
                    </FormSection>
                ) : null}
            </Form>
        </View>
    );
}
