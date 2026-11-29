import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Globe, Smartphone, Tablet } from 'lucide-react-native';
import { Alert, RefreshControl, ScrollView, View } from 'react-native';

import { unwrap, unwrapEmpty, type Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { qk } from '@/api/keys';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import {
    Badge,
    Button,
    ErrorState,
    ListRow,
    LoadingState,
    Screen,
    Section,
    Text,
    useToast,
} from '@/ui';

import { describeUserAgent, useBack, useContentStyle } from './common';

/** Browser sessions only: app sessions are listed as devices. */
export function browserSessions(sessions: Schemas['SessionInfo'][]) {
    return sessions
        .filter((s) => !s.device)
        .sort(
            (a, b) =>
                Number(b.current) - Number(a.current) ||
                b.last_seen_at.localeCompare(a.last_seen_at),
        );
}

/**
 * Where the person is signed in: the app on phones and tablets (with push
 * on or off) and browser sessions. Any of them can be signed out except
 * this device, which signs out from Settings.
 */
export function DevicesScreen() {
    const { t, intl } = useI18n();
    const back = useBack();
    const toast = useToast();
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    const content = useContentStyle();
    const { colors, spacing } = useTheme();

    const devices = useQuery({
        queryKey: qk.devices(ws.id),
        queryFn: async () => (await unwrap(api.GET('/me/devices'))).data,
    });
    const sessions = useQuery({
        queryKey: qk.sessions(ws.id),
        queryFn: async () => (await unwrap(api.GET('/me/sessions'))).data,
    });
    const refresh = () => {
        void queryClient.invalidateQueries({ queryKey: qk.devices(ws.id) });
        void queryClient.invalidateQueries({ queryKey: qk.sessions(ws.id) });
    };
    const done = (message: string) => ({
        onSuccess: () => {
            toast.show(message, 'success');
            refresh();
        },
        onError: (err: unknown) => toast.show(errorMessage(t, err), 'error'),
    });
    const revokeDevice = useMutation({
        mutationFn: (id: string) =>
            unwrapEmpty(
                api.DELETE('/me/devices/{deviceId}', {
                    params: { path: { deviceId: id } },
                }),
            ),
        ...done(t('settings.revoked')),
    });
    const revokeSession = useMutation({
        mutationFn: (id: string) =>
            unwrapEmpty(
                api.DELETE('/me/sessions/{sessionId}', {
                    params: { path: { sessionId: id } },
                }),
            ),
        ...done(t('settings.revoked')),
    });
    const revokeOthers = useMutation({
        mutationFn: () => unwrapEmpty(api.DELETE('/me/sessions')),
        ...done(t('settings.revokedOthers')),
    });

    const confirm = (title: string, action: string, run: () => void) =>
        Alert.alert(title, undefined, [
            { text: t('common.cancel'), style: 'cancel' },
            { text: action, style: 'destructive', onPress: run },
        ]);

    if (devices.isPending || sessions.isPending)
        return (
            <Screen title={t('settings.devices')} onBack={back}>
                <LoadingState />
            </Screen>
        );
    if (!devices.data && !sessions.data)
        return (
            <Screen title={t('settings.devices')} onBack={back}>
                <ErrorState
                    body={errorMessage(t, devices.error ?? sessions.error)}
                    onRetry={refresh}
                />
            </Screen>
        );
    const browsers = browserSessions(sessions.data ?? []);
    const hasOthers = browsers.some((s) => !s.current);

    return (
        <Screen
            title={t('settings.devices')}
            onBack={back}
            scroll={false}
            testID="settings-devices-screen"
        >
            <ScrollView
                contentContainerStyle={[
                    { paddingBottom: spacing.xxxl },
                    content,
                ]}
                refreshControl={
                    <RefreshControl
                        refreshing={
                            devices.isRefetching || sessions.isRefetching
                        }
                        onRefresh={refresh}
                        tintColor={colors.primary}
                    />
                }
            >
                <Section title={t('settings.appDevices')}>
                    {(devices.data ?? []).map((d) => {
                        const Icon = /ipad|tablet/i.test(d.name)
                            ? Tablet
                            : Smartphone;
                        return (
                            <ListRow
                                key={d.id}
                                testID={`device-${d.id}`}
                                title={
                                    d.current
                                        ? `${d.name} · ${t('settings.thisDevice')}`
                                        : d.name
                                }
                                subtitle={`${t('settings.deviceMeta', {
                                    os: d.os_version || d.platform,
                                    version: d.app_version || '–',
                                })} · ${
                                    d.push
                                        ? t('settings.pushOn')
                                        : t('settings.pushOff')
                                }\n${t('settings.lastActive', {
                                    time: formatWhen(d.last_seen_at, intl),
                                })}`}
                                leading={
                                    <Icon color={colors.primary} size={22} />
                                }
                                trailing={
                                    d.current ? (
                                        <Badge
                                            tone="primary"
                                            label={t('settings.current')}
                                        />
                                    ) : (
                                        <Button
                                            label={t('settings.revoke')}
                                            variant="ghost"
                                            onPress={() =>
                                                confirm(
                                                    t(
                                                        'settings.revokeDeviceConfirm',
                                                        { name: d.name },
                                                    ),
                                                    t('settings.revoke'),
                                                    () =>
                                                        revokeDevice.mutate(
                                                            d.id,
                                                        ),
                                                )
                                            }
                                        />
                                    )
                                }
                            />
                        );
                    })}
                </Section>
                <Section title={t('settings.browserSessions')}>
                    {browsers.length === 0 ? (
                        <ListRow title={t('settings.noSessions')} />
                    ) : (
                        browsers.map((s) => (
                            <ListRow
                                key={s.id}
                                testID={`session-${s.id}`}
                                title={
                                    describeUserAgent(s.user_agent) ??
                                    t('settings.unknownBrowser')
                                }
                                subtitle={[
                                    s.ip,
                                    t('settings.lastActive', {
                                        time: formatWhen(s.last_seen_at, intl),
                                    }),
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                leading={
                                    <Globe color={colors.textMuted} size={22} />
                                }
                                trailing={
                                    s.current ? (
                                        <Badge
                                            tone="primary"
                                            label={t('settings.current')}
                                        />
                                    ) : (
                                        <Button
                                            label={t('settings.revoke')}
                                            variant="ghost"
                                            onPress={() =>
                                                confirm(
                                                    t(
                                                        'settings.revokeSessionConfirm',
                                                    ),
                                                    t('settings.revoke'),
                                                    () =>
                                                        revokeSession.mutate(
                                                            s.id,
                                                        ),
                                                )
                                            }
                                        />
                                    )
                                }
                            />
                        ))
                    )}
                </Section>
                {hasOthers ? (
                    <View style={{ padding: spacing.lg }}>
                        <Button
                            testID="sessions-revoke-others"
                            label={t('settings.revokeOthers')}
                            variant="danger"
                            block
                            loading={revokeOthers.isPending}
                            onPress={() =>
                                confirm(
                                    t('settings.revokeOthersConfirm'),
                                    t('settings.revokeOthers'),
                                    () => revokeOthers.mutate(),
                                )
                            }
                        />
                    </View>
                ) : null}
                <Text
                    variant="caption"
                    color="textMuted"
                    style={{ paddingHorizontal: spacing.xl }}
                >
                    {ws.host}
                </Text>
            </ScrollView>
        </Screen>
    );
}
