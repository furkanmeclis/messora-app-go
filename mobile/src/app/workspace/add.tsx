import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { Button, Text, TextField, useToast } from '@/ui';
import { verifyWorkspaceHost } from '@/workspace/verify';
import { useWorkspaces } from '@/workspace/workspaces';

/**
 * Connects the app to a workspace host. Sign-in on that host (and the list
 * of workspaces at the shared host) comes with Mobile 2/4 and 3/4.
 */
export default function AddWorkspace() {
    const t = useT();
    const router = useRouter();
    const toast = useToast();
    const insets = useSafeAreaInsets();
    const { colors, spacing } = useTheme();
    const { add } = useWorkspaces();
    const [value, setValue] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const submit = async () => {
        setBusy(true);
        setError(null);
        const res = await verifyWorkspaceHost(value);
        setBusy(false);
        if (!res.ok) {
            setError(
                res.reason === 'invalid'
                    ? t('workspace.hostInvalid')
                    : t('workspace.hostUnreachable', { host: value.trim() }),
            );
            return;
        }
        add({
            host: res.host.host,
            origin: res.host.origin,
            name: res.host.host,
            addedAt: new Date().toISOString(),
        });
        toast.show(t('workspace.added', { name: res.host.host }), 'success');
        router.dismissAll();
        router.replace('/inbox');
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
                    gap: spacing.lg,
                    width: '100%',
                    maxWidth: 520,
                    alignSelf: 'center',
                }}
            >
                <Text variant="title">{t('workspace.addTitle')}</Text>
                <Text color="textMuted">{t('workspace.addBody')}</Text>
                <TextField
                    testID="workspace-host"
                    label={t('workspace.hostLabel')}
                    placeholder={t('workspace.hostPlaceholder')}
                    value={value}
                    onChangeText={setValue}
                    error={error}
                    hint={t('workspace.signInLater')}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    textContentType="URL"
                    returnKeyType="go"
                    onSubmitEditing={submit}
                    autoFocus
                />
                <View
                    style={{
                        flexDirection: 'row',
                        gap: spacing.sm,
                        justifyContent: 'flex-end',
                    }}
                >
                    <Button
                        label={t('common.cancel')}
                        variant="ghost"
                        onPress={() => router.back()}
                    />
                    <Button
                        testID="workspace-continue"
                        label={
                            busy
                                ? t('workspace.checking')
                                : t('common.continue')
                        }
                        loading={busy}
                        disabled={!value.trim()}
                        onPress={submit}
                    />
                </View>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}
