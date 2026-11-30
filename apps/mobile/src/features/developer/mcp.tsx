import { Plug, Unplug } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { LockedFeature } from '@/features/gates/locked';
import { useT } from '@/i18n/i18n';
import {
    Badge,
    Button,
    Card,
    EmptyState,
    ErrorState,
    LoadingState,
    SegmentedControl,
    Text,
    useToast,
} from '@/ui';

import {
    useMcpConnections,
    useMcpInfo,
    useRevokeMcp,
    type McpConnection,
    type McpScope,
} from './api';
import { CopyValue, ExistingLockedBanner, useWhen } from './parts';

/**
 * Connected AI apps: the MCP address to add to an AI client and the apps
 * that act as the member (admins can list every member's). Revoking ends an
 * app's access at once. Without the MCP feature, existing connections can
 * still be revoked.
 */
export function McpSection() {
    const t = useT();
    const can = useCan();
    const { spacing } = useTheme();
    const admin = can('api_keys.manage');
    const [scope, setScope] = useState<McpScope>('mine');
    const info = useMcpInfo();
    const conns = useMcpConnections(admin ? scope : 'mine');
    if (info.isPending || conns.isPending) return <LoadingState />;
    if (info.isError || conns.isError)
        return (
            <ErrorState
                body={errorMessage(t, info.error ?? conns.error)}
                onRetry={() => {
                    void info.refetch();
                    void conns.refetch();
                }}
            />
        );
    const locked = !info.data.in_plan;
    const list = conns.data;
    if (locked && list.length === 0 && scope === 'mine')
        return <LockedFeature feature="mcp_server" compact />;
    return (
        <View testID="mcp" style={{ padding: spacing.lg, gap: spacing.lg }}>
            <Text color="textMuted">{t('developer.mcp.description')}</Text>
            {locked ? <ExistingLockedBanner /> : null}
            <Card>
                <Text variant="heading">
                    {t('developer.mcp.endpointTitle')}
                </Text>
                <Text variant="caption" color="textMuted">
                    {t('developer.mcp.endpointHint')}
                </Text>
                <CopyValue
                    value={info.data.endpoint}
                    label={t('developer.mcp.copy')}
                    copiedText={t('developer.mcp.copied')}
                    testID="mcp-endpoint"
                />
                <Text variant="caption" color="textMuted">
                    {t('developer.mcp.tools', { count: info.data.tools })}
                </Text>
            </Card>
            {admin ? (
                <SegmentedControl
                    label={t('developer.mcp.title')}
                    value={scope}
                    onChange={setScope}
                    options={[
                        { value: 'mine', label: t('developer.mcp.mine') },
                        {
                            value: 'workspace',
                            label: t('developer.mcp.workspace'),
                        },
                    ]}
                    testID="mcp-scope"
                />
            ) : null}
            {list.length === 0 ? (
                <EmptyState
                    icon={Plug}
                    title={t('developer.mcp.empty')}
                    body={t('developer.mcp.emptyHint')}
                />
            ) : (
                list.map((c) => (
                    <ConnectionCard
                        key={c.id}
                        c={c}
                        showMember={scope === 'workspace'}
                    />
                ))
            )}
        </View>
    );
}

function ConnectionCard({
    c,
    showMember,
}: {
    c: McpConnection;
    showMember: boolean;
}) {
    const t = useT();
    const toast = useToast();
    const when = useWhen();
    const { spacing } = useTheme();
    const revoke = useRevokeMcp();
    const live = !c.revoked_at;
    const confirm = () =>
        Alert.alert(
            t('developer.mcp.confirmTitle', { client: c.client.name }),
            t('developer.mcp.confirmBody'),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('developer.mcp.disconnect'),
                    style: 'destructive',
                    onPress: () =>
                        revoke.mutate(c.id, {
                            onSuccess: () =>
                                toast.show(
                                    t('developer.mcp.disconnected'),
                                    'success',
                                ),
                            onError: (e) =>
                                toast.show(errorMessage(t, e), 'error'),
                        }),
                },
            ],
        );
    return (
        <Card testID={`mcp-${c.id}`}>
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                }}
            >
                <Text variant="heading" style={{ flex: 1 }} numberOfLines={1}>
                    {c.client.name}
                </Text>
                {!c.client.verified ? (
                    <Badge
                        tone="warning"
                        label={t('developer.mcp.unverified')}
                    />
                ) : null}
                {!live ? (
                    <Badge tone="neutral" label={t('developer.mcp.revoked')} />
                ) : null}
            </View>
            {showMember ? (
                <Text variant="caption" color="textMuted">
                    {c.user.name} · {c.user.email}
                </Text>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {c.scopes.map((s) => (
                    <Badge key={s} tone="neutral" label={s} />
                ))}
            </View>
            <Text variant="caption" color="textMuted">
                {t('developer.mcp.connected', { when: when(c.created_at) })} ·{' '}
                {t('developer.mcp.lastUsed', { when: when(c.last_used_at) })} ·{' '}
                {t('developer.mcp.calls', { count: c.tool_calls })}
            </Text>
            {live ? (
                <Button
                    variant="danger"
                    icon={Unplug}
                    label={t('developer.mcp.disconnect')}
                    loading={revoke.isPending}
                    onPress={confirm}
                    testID={`mcp-revoke-${c.id}`}
                />
            ) : null}
        </Card>
    );
}
