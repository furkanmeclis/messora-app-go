import { KeyRound, Plus, Trash2 } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Alert, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { apiBaseUrl } from '@/api/host';
import { useApi, useCan, useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { planHas } from '@/features/gates/gates';
import { LockedFeature } from '@/features/gates/locked';
import { useT } from '@/i18n/i18n';
import {
    Badge,
    Button,
    Card,
    Chip,
    EmptyState,
    ErrorState,
    LoadingState,
    Sheet,
    Text,
    TextField,
    useToast,
} from '@/ui';

import {
    createKeyBody,
    groupScopes,
    useApiKeys,
    useCreateApiKey,
    usePermissionCatalogue,
    useRevokeApiKey,
    type ApiKey,
} from './api';
import { CopyValue, ExistingLockedBanner, SecretSheet, useWhen } from './parts';

/**
 * API keys: the workspace's API address, the keys (name, prefix, scopes,
 * last use) and creating one, whose secret is shown once. Without the
 * public_api feature, existing keys can still be revoked.
 */
export function ApiKeysSection() {
    const t = useT();
    const toast = useToast();
    const { ws } = useApi();
    const me = useMe();
    const { spacing } = useTheme();
    const keys = useApiKeys();
    const [creating, setCreating] = useState(false);
    const [secret, setSecret] = useState<string | null>(null);
    const locked = !planHas(me.data, 'public_api');

    if (keys.isPending) return <LoadingState />;
    if (keys.isError)
        return (
            <ErrorState
                body={errorMessage(t, keys.error)}
                onRetry={() => void keys.refetch()}
            />
        );
    const list = keys.data;
    if (locked && list.length === 0)
        return <LockedFeature feature="public_api" compact />;
    const base = me.data?.tenant?.api_base_url || apiBaseUrl(ws.origin);

    return (
        <View
            testID="api-keys"
            style={{ padding: spacing.lg, gap: spacing.lg }}
        >
            <Text color="textMuted">{t('developer.apiKeys.description')}</Text>
            <Card>
                <Text variant="heading">
                    {t('developer.apiKeys.baseTitle')}
                </Text>
                <Text variant="caption" color="textMuted">
                    {t('developer.apiKeys.baseBody')}
                </Text>
                <CopyValue
                    value={base}
                    label={t('developer.apiKeys.copyBase')}
                    copiedText={t('developer.apiKeys.baseCopied')}
                    testID="api-base"
                />
            </Card>
            {locked ? (
                <ExistingLockedBanner />
            ) : (
                <Button
                    icon={Plus}
                    label={t('developer.apiKeys.create')}
                    onPress={() => setCreating(true)}
                    testID="api-key-create"
                />
            )}
            {list.length === 0 ? (
                <EmptyState
                    icon={KeyRound}
                    title={t('developer.apiKeys.empty')}
                    body={t('developer.apiKeys.emptyHint')}
                />
            ) : (
                list.map((k) => <KeyCard key={k.id} apiKey={k} />)
            )}
            <CreateKeySheet
                visible={creating}
                onClose={() => setCreating(false)}
                onCreated={(s) => {
                    setCreating(false);
                    setSecret(s);
                }}
            />
            <SecretSheet
                secret={secret}
                title={t('developer.apiKeys.createdTitle')}
                body={t('developer.apiKeys.createdBody')}
                onClose={() => {
                    setSecret(null);
                    toast.show(t('common.saved'), 'success');
                }}
            />
        </View>
    );
}

function KeyCard({ apiKey: k }: { apiKey: ApiKey }) {
    const t = useT();
    const toast = useToast();
    const when = useWhen();
    const revoke = useRevokeApiKey();
    const { spacing } = useTheme();
    const confirm = () =>
        Alert.alert(
            t('developer.apiKeys.revokeTitle', { name: k.name }),
            t('developer.apiKeys.revokeBody'),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('developer.apiKeys.revoke'),
                    style: 'destructive',
                    onPress: () =>
                        revoke.mutate(k.id, {
                            onSuccess: () =>
                                toast.show(
                                    t('developer.apiKeys.revoked'),
                                    'success',
                                ),
                            onError: (e) =>
                                toast.show(errorMessage(t, e), 'error'),
                        }),
                },
            ],
        );
    return (
        <Card testID={`api-key-${k.id}`}>
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                }}
            >
                <View style={{ flex: 1, gap: spacing.xxs }}>
                    <Text variant="heading" numberOfLines={1}>
                        {k.name}
                    </Text>
                    <Text
                        variant="caption"
                        color="textMuted"
                        style={{ fontFamily: 'monospace' }}
                    >
                        {k.prefix}…
                    </Text>
                </View>
                <Badge
                    tone="primary"
                    label={t('developer.apiKeys.scopesCount', {
                        count: k.scopes.length,
                    })}
                />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {k.scopes.map((s) => (
                    <Badge key={s} tone="neutral" label={s} />
                ))}
            </View>
            <Text variant="caption" color="textMuted">
                {k.last_used_at
                    ? t('developer.apiKeys.lastUsed', {
                          when: when(k.last_used_at),
                      })
                    : t('developer.apiKeys.neverUsed')}
                {k.expires_at
                    ? ` · ${t('developer.apiKeys.expiresAt', { when: when(k.expires_at) })}`
                    : ''}
                {k.created_by
                    ? ` · ${t('developer.apiKeys.createdBy', { name: k.created_by })}`
                    : ''}
            </Text>
            <Button
                variant="danger"
                icon={Trash2}
                label={t('developer.apiKeys.revoke')}
                loading={revoke.isPending}
                onPress={confirm}
                testID={`api-key-revoke-${k.id}`}
            />
        </Card>
    );
}

function CreateKeySheet({
    visible,
    onClose,
    onCreated,
}: {
    visible: boolean;
    onClose: () => void;
    onCreated: (secret: string) => void;
}) {
    const t = useT();
    const toast = useToast();
    const me = useMe();
    const can = useCan();
    const { spacing } = useTheme();
    const catalogue = usePermissionCatalogue(visible && can('users.manage'));
    const groups = useMemo(
        () => groupScopes(me.data?.permissions ?? [], catalogue.data ?? []),
        [me.data?.permissions, catalogue.data],
    );
    const all = groups.flatMap((g) => g.scopes.map((s) => s.key));
    const [name, setName] = useState('');
    const [days, setDays] = useState('');
    const [scopes, setScopes] = useState<string[]>([]);
    const [error, setError] = useState<string | null>(null);
    const create = useCreateApiKey();
    const toggle = (k: string) =>
        setScopes((s) =>
            s.includes(k) ? s.filter((x) => x !== k) : [...s, k],
        );
    const reset = () => {
        setName('');
        setDays('');
        setScopes([]);
        setError(null);
    };
    const submit = () => {
        const r = createKeyBody({ name, scopes, expiresDays: days });
        if (!r.ok) {
            setError(
                r.error === 'name'
                    ? t('developer.apiKeys.errorName')
                    : r.error === 'scopes'
                      ? t('developer.apiKeys.errorScopes')
                      : t('developer.apiKeys.errorExpires'),
            );
            return;
        }
        setError(null);
        create.mutate(r.body, {
            onSuccess: (data) => {
                reset();
                onCreated(data.secret);
            },
            onError: (e) => toast.show(errorMessage(t, e), 'error'),
        });
    };
    return (
        <Sheet
            visible={visible}
            onClose={onClose}
            title={t('developer.apiKeys.createTitle')}
        >
            <View testID="api-key-form" style={{ gap: spacing.md }}>
                <TextField
                    label={t('developer.apiKeys.name')}
                    placeholder={t('developer.apiKeys.namePlaceholder')}
                    value={name}
                    onChangeText={setName}
                    maxLength={100}
                    testID="api-key-name"
                />
                <TextField
                    label={t('developer.apiKeys.expires')}
                    hint={t('developer.apiKeys.expiresHint')}
                    value={days}
                    onChangeText={setDays}
                    keyboardType="number-pad"
                    testID="api-key-expires"
                />
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                    }}
                >
                    <Text variant="label">
                        {t('developer.apiKeys.scopes')} ·{' '}
                        {t('developer.apiKeys.scopesCount', {
                            count: scopes.length,
                        })}
                    </Text>
                    <Button
                        variant="ghost"
                        label={t('developer.apiKeys.selectAll')}
                        onPress={() =>
                            setScopes(scopes.length === all.length ? [] : all)
                        }
                    />
                </View>
                {groups.map((g) => (
                    <View key={g.module} style={{ gap: spacing.xs }}>
                        <Text variant="overline" color="textMuted">
                            {g.module}
                        </Text>
                        <View
                            style={{
                                flexDirection: 'row',
                                flexWrap: 'wrap',
                                gap: spacing.xs,
                            }}
                        >
                            {g.scopes.map((s) => (
                                <Chip
                                    key={s.key}
                                    testID={`scope-${s.key}`}
                                    label={s.key}
                                    selected={scopes.includes(s.key)}
                                    onPress={() => toggle(s.key)}
                                />
                            ))}
                        </View>
                    </View>
                ))}
                {error ? (
                    <Text color="danger" testID="api-key-error" role="alert">
                        {error}
                    </Text>
                ) : null}
                <Button
                    label={t('developer.apiKeys.create')}
                    loading={create.isPending}
                    onPress={submit}
                    testID="api-key-submit"
                />
            </View>
        </Sheet>
    );
}
