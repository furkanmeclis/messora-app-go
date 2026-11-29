import { useRouter } from 'expo-router';
import { Building2, Server } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { config } from '@/config';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { Button, Card, ListRow, Text, TextField } from '@/ui';
import { verifyWorkspaceHost } from '@/workspace/verify';

/**
 * Step one of signing in: where the workspace lives. The shared app host
 * is one tap; a company address, custom domain or staging server is typed.
 */
export default function AddWorkspace() {
    const t = useT();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { colors, spacing } = useTheme();
    const [custom, setCustom] = useState(false);
    const [value, setValue] = useState('');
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
            }
            return;
        }
        router.push({
            pathname: '/sign-in',
            params: { origin: res.host.origin },
        });
    };

    return (
        <KeyboardAvoidingView
            style={{ flex: 1, backgroundColor: colors.background }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                    padding: spacing.xl,
                    paddingTop: insets.top + spacing.xl,
                    paddingBottom: insets.bottom + spacing.xl,
                    gap: spacing.lg,
                    width: '100%',
                    maxWidth: 520,
                    alignSelf: 'center',
                }}
            >
                <Text variant="title">{t('workspace.addTitle')}</Text>
                <Text color="textMuted">{t('workspace.addBody')}</Text>
                <Card style={{ padding: spacing.xs }}>
                    <ListRow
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
                                <Text variant="caption" color="textMuted">
                                    {t('workspace.checking')}
                                </Text>
                            ) : null
                        }
                        chevron
                        onPress={() => void go(config.defaultHost)}
                    />
                    <ListRow
                        testID="workspace-custom"
                        title={t('auth.otherAddress')}
                        subtitle={t('auth.advancedHint')}
                        leading={<Server color={colors.textMuted} size={22} />}
                        selected={custom}
                        onPress={() => setCustom(true)}
                    />
                </Card>
                {custom ? (
                    <View style={{ gap: spacing.md }}>
                        <TextField
                            testID="workspace-host"
                            label={t('workspace.hostLabel')}
                            placeholder={t('workspace.hostPlaceholder')}
                            value={value}
                            onChangeText={setValue}
                            error={error}
                            autoCapitalize="none"
                            autoCorrect={false}
                            keyboardType="url"
                            textContentType="URL"
                            returnKeyType="go"
                            onSubmitEditing={() => void go(value)}
                            autoFocus
                        />
                        <Button
                            testID="workspace-continue"
                            label={
                                busy && busy === value
                                    ? t('workspace.checking')
                                    : t('common.continue')
                            }
                            loading={Boolean(busy) && busy === value}
                            disabled={!value.trim()}
                            block
                            onPress={() => void go(value)}
                        />
                    </View>
                ) : error ? (
                    <Text color="danger" role="alert">
                        {error}
                    </Text>
                ) : null}
                <Button
                    label={t('common.cancel')}
                    variant="ghost"
                    onPress={() => router.back()}
                />
            </ScrollView>
        </KeyboardAvoidingView>
    );
}
