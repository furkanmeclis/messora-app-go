import { KeyRound, Plus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { apiBaseUrl } from '@/api/host';
import { useApi, useCan, useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { planHas } from '@/features/gates/gates';
import { LockedFeature } from '@/features/gates/locked';
import { useT } from '@/i18n/i18n';
import {
    Form,
    FormItem,
    FormSection,
    NativeSheet,
    SheetButton,
    SheetField,
    SheetRow,
    StateView,
    useToast,
} from '@/ui/kit';

import {
    createKeyBody,
    groupScopes,
    useApiKeys,
    useCreateApiKey,
    usePermissionCatalogue,
    useRevokeApiKey,
    type ApiKey,
} from './api';
import {
    CopyItem,
    ExistingLockedItem,
    LinkButton,
    Note,
    SecretSheet,
    SheetHeading,
    SheetScroll,
    useWhen,
} from './parts';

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
    const { colors } = useTheme();
    const keys = useApiKeys();
    const [creating, setCreating] = useState(false);
    const [secret, setSecret] = useState<string | null>(null);
    const locked = !planHas(me.data, 'public_api');

    if (keys.isPending) return <StateView kind="loading" />;
    if (keys.isError)
        return (
            <StateView
                kind="error"
                body={errorMessage(t, keys.error)}
                onRetry={() => void keys.refetch()}
            />
        );
    const list = keys.data;
    if (locked && list.length === 0)
        return <LockedFeature feature="public_api" compact />;
    const base = me.data?.tenant?.api_base_url || apiBaseUrl(ws.origin);

    return (
        <>
            <View testID="api-keys" style={{ flex: 1 }}>
                <Form>
                    <FormSection
                        title={t('developer.apiKeys.baseTitle')}
                        footer={`${t('developer.apiKeys.baseBody')} ${t('developer.apiKeys.description')}`}
                    >
                        <CopyItem
                            testID="api-base"
                            title={t('developer.apiKeys.copyBase')}
                            value={base}
                            copiedText={t('developer.apiKeys.baseCopied')}
                        />
                    </FormSection>
                    <FormSection>
                        {locked ? (
                            <ExistingLockedItem />
                        ) : (
                            <FormItem
                                testID="api-key-create"
                                title={t('developer.apiKeys.create')}
                                tone="accent"
                                leading={
                                    <Plus color={colors.primary} size={20} />
                                }
                                onPress={() => setCreating(true)}
                            />
                        )}
                    </FormSection>
                    {list.length === 0 ? (
                        <FormSection footer={t('developer.apiKeys.emptyHint')}>
                            <FormItem
                                title={t('developer.apiKeys.empty')}
                                leading={
                                    <KeyRound
                                        color={colors.textMuted}
                                        size={20}
                                    />
                                }
                            />
                        </FormSection>
                    ) : (
                        list.map((k) => <KeySection key={k.id} apiKey={k} />)
                    )}
                </Form>
            </View>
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
        </>
    );
}

function KeySection({ apiKey: k }: { apiKey: ApiKey }) {
    const t = useT();
    const toast = useToast();
    const when = useWhen();
    const { colors } = useTheme();
    const revoke = useRevokeApiKey();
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
    const usage = [
        k.last_used_at
            ? t('developer.apiKeys.lastUsed', { when: when(k.last_used_at) })
            : t('developer.apiKeys.neverUsed'),
        k.expires_at
            ? t('developer.apiKeys.expiresAt', { when: when(k.expires_at) })
            : null,
        k.created_by
            ? t('developer.apiKeys.createdBy', { name: k.created_by })
            : null,
    ]
        .filter(Boolean)
        .join(' · ');
    return (
        <FormSection testID={`api-key-${k.id}`}>
            <FormItem
                title={k.name}
                subtitle={`${k.prefix}…`}
                trailing={t('developer.apiKeys.scopesCount', {
                    count: k.scopes.length,
                })}
            />
            <FormItem title={k.scopes.join(', ')} subtitle={usage} />
            <FormItem
                testID={`api-key-revoke-${k.id}`}
                title={t('developer.apiKeys.revoke')}
                tone="destructive"
                trailing={
                    revoke.isPending ? (
                        <ActivityIndicator color={colors.danger} />
                    ) : undefined
                }
                onPress={revoke.isPending ? undefined : confirm}
            />
        </FormSection>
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
        <NativeSheet
            visible={visible}
            onClose={onClose}
            size="full"
            title={t('developer.apiKeys.createTitle')}
        >
            <SheetScroll testID="api-key-form">
                <SheetField
                    label={t('developer.apiKeys.name')}
                    placeholder={t('developer.apiKeys.namePlaceholder')}
                    value={name}
                    onChangeText={setName}
                    maxLength={100}
                    error={
                        error === t('developer.apiKeys.errorName')
                            ? error
                            : null
                    }
                    testID="api-key-name"
                />
                <SheetField
                    label={t('developer.apiKeys.expires')}
                    hint={t('developer.apiKeys.expiresHint')}
                    value={days}
                    onChangeText={setDays}
                    keyboardType="number-pad"
                    testID="api-key-expires"
                />
                <SheetHeading
                    right={
                        <LinkButton
                            label={t('developer.apiKeys.selectAll')}
                            onPress={() =>
                                setScopes(
                                    scopes.length === all.length ? [] : all,
                                )
                            }
                        />
                    }
                >
                    {`${t('developer.apiKeys.scopes')} · ${t(
                        'developer.apiKeys.scopesCount',
                        { count: scopes.length },
                    )}`}
                </SheetHeading>
                {groups.map((g) => (
                    <SheetScopeGroup
                        key={g.module}
                        title={g.module}
                        items={g.scopes.map((s) => ({
                            key: s.key,
                            hint:
                                s.description && s.description !== s.key
                                    ? s.description
                                    : undefined,
                        }))}
                        selected={scopes}
                        onToggle={toggle}
                    />
                ))}
                {error ? (
                    <Note tone="danger" testID="api-key-error">
                        {error}
                    </Note>
                ) : null}
                <SheetButton
                    label={t('developer.apiKeys.create')}
                    loading={create.isPending}
                    onPress={submit}
                    testID="api-key-submit"
                />
            </SheetScroll>
        </NativeSheet>
    );
}

/** A group of choices (scopes, events) with check marks. */
export function SheetScopeGroup({
    title,
    items,
    selected,
    onToggle,
    testPrefix = 'scope',
}: {
    title: string;
    items: { key: string; hint?: string }[];
    selected: readonly string[];
    onToggle: (key: string) => void;
    testPrefix?: string;
}) {
    return (
        <>
            <SheetHeading>{title}</SheetHeading>
            <View style={{ marginHorizontal: -16 }}>
                {items.map((s) => (
                    <SheetRow
                        key={s.key}
                        testID={`${testPrefix}-${s.key}`}
                        title={s.key}
                        subtitle={s.hint}
                        checked={selected.includes(s.key)}
                        onPress={() => onToggle(s.key)}
                    />
                ))}
            </View>
        </>
    );
}
