import { Plug, Wrench } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { LockedFeature } from '@/features/gates/locked';
import { useT } from '@/i18n/i18n';
import {
    Form,
    FormItem,
    FormPicker,
    FormSection,
    StateView,
    useToast,
} from '@/ui/kit';

import {
    useMcpConnections,
    useMcpInfo,
    useRevokeMcp,
    type McpConnection,
    type McpScope,
} from './api';
import { CopyItem, ExistingLockedItem, useWhen } from './parts';

/**
 * Connected AI apps: the MCP address to add to an AI client and the apps
 * that act as the member (admins can list every member's). Revoking ends an
 * app's access at once. Without the MCP feature, existing connections can
 * still be revoked.
 */
export function McpSection() {
    const t = useT();
    const can = useCan();
    const { colors } = useTheme();
    const admin = can('api_keys.manage');
    const [scope, setScope] = useState<McpScope>('mine');
    const info = useMcpInfo();
    const conns = useMcpConnections(admin ? scope : 'mine');
    if (info.isPending || conns.isPending) return <StateView kind="loading" />;
    if (info.isError || conns.isError)
        return (
            <StateView
                kind="error"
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
        <View testID="mcp" style={{ flex: 1 }}>
            <Form>
                {locked ? (
                    <FormSection>
                        <ExistingLockedItem />
                    </FormSection>
                ) : null}
                <FormSection
                    title={t('developer.mcp.endpointTitle')}
                    footer={`${t('developer.mcp.endpointHint')} ${t('developer.mcp.description')}`}
                >
                    <CopyItem
                        testID="mcp-endpoint"
                        title={t('developer.mcp.copy')}
                        value={info.data.endpoint}
                        copiedText={t('developer.mcp.copied')}
                    />
                    <FormItem
                        title={t('developer.mcp.tools', {
                            count: info.data.tools,
                        })}
                        leading={<Wrench color={colors.textMuted} size={18} />}
                    />
                </FormSection>
                {admin ? (
                    <FormSection title={t('developer.mcp.title')}>
                        <FormPicker<McpScope>
                            testID="mcp-scope"
                            label={t('developer.mcp.title')}
                            value={scope}
                            onChange={setScope}
                            options={[
                                {
                                    value: 'mine',
                                    label: t('developer.mcp.mine'),
                                },
                                {
                                    value: 'workspace',
                                    label: t('developer.mcp.workspace'),
                                },
                            ]}
                        />
                    </FormSection>
                ) : null}
                {list.length === 0 ? (
                    <FormSection footer={t('developer.mcp.emptyHint')}>
                        <FormItem
                            title={t('developer.mcp.empty')}
                            leading={
                                <Plug color={colors.textMuted} size={18} />
                            }
                        />
                    </FormSection>
                ) : (
                    list.map((c) => (
                        <ConnectionSection
                            key={c.id}
                            c={c}
                            showMember={scope === 'workspace'}
                        />
                    ))
                )}
            </Form>
        </View>
    );
}

function ConnectionSection({
    c,
    showMember,
}: {
    c: McpConnection;
    showMember: boolean;
}) {
    const t = useT();
    const toast = useToast();
    const when = useWhen();
    const { colors } = useTheme();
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
    const flags = [
        !c.client.verified ? t('developer.mcp.unverified') : null,
        !live ? t('developer.mcp.revoked') : null,
    ]
        .filter(Boolean)
        .join(' · ');
    return (
        <FormSection testID={`mcp-${c.id}`}>
            <FormItem
                title={c.client.name}
                subtitle={
                    showMember ? `${c.user.name} · ${c.user.email}` : undefined
                }
                trailing={flags || undefined}
            />
            <FormItem
                title={c.scopes.join(', ')}
                subtitle={[
                    t('developer.mcp.connected', { when: when(c.created_at) }),
                    t('developer.mcp.lastUsed', { when: when(c.last_used_at) }),
                    t('developer.mcp.calls', { count: c.tool_calls }),
                ].join(' · ')}
            />
            {live ? (
                <FormItem
                    testID={`mcp-revoke-${c.id}`}
                    title={t('developer.mcp.disconnect')}
                    tone="destructive"
                    trailing={
                        revoke.isPending ? (
                            <ActivityIndicator color={colors.danger} />
                        ) : undefined
                    }
                    onPress={revoke.isPending ? undefined : confirm}
                />
            ) : null}
        </FormSection>
    );
}
