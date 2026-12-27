import { beforeUppercase } from '@/i18n/text';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Globe, LogOut, Smartphone, Tablet } from 'lucide-react-native';
import { Alert, Platform, Text, View } from 'react-native';

import { unwrap, unwrapEmpty, type Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { qk } from '@/api/keys';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import {
    Cell,
    ContextMenu,
    MAX_FONT_SCALE,
    NativeList,
    SheetButton,
    SwipeCell,
    systemType,
    useToast,
    type SwipeAction,
} from '@/ui/kit';

import { describeUserAgent, SettingsPage } from './common';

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

type Device = Schemas['MobileDevice'];
type Session = Schemas['SessionInfo'];

type Recognized = Schemas['RecognizedDevice'];

type Row =
    | { kind: 'header'; key: string; title: string }
    | { kind: 'device'; key: string; device: Device }
    | { kind: 'session'; key: string; session: Session }
    | { kind: 'recognized'; key: string; device: Recognized }
    | { kind: 'hint'; key: string; title: string }
    | { kind: 'empty'; key: string; title: string }
    | { kind: 'footer'; key: string };

/**
 * Where the person is signed in: the app on phones and tablets (with push
 * on or off) and browser sessions. Any of them can be signed out (swipe,
 * long press or the screen reader's actions) except this device, which
 * signs out from Settings. Below them the devices where the password alone
 * signs in (docs/SIGN_IN.md); older servers know none, and the section stays
 * away.
 */
export function DevicesScreen() {
    const { locale, t, intl } = useI18n();
    const toast = useToast();
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    const { colors, spacing } = useTheme();

    const devices = useQuery({
        queryKey: qk.devices(ws.id),
        queryFn: async () => (await unwrap(api.GET('/me/devices'))).data,
    });
    const sessions = useQuery({
        queryKey: qk.sessions(ws.id),
        queryFn: async () => (await unwrap(api.GET('/me/sessions'))).data,
    });
    const recognized = useQuery({
        queryKey: qk.recognizedDevices(ws.id),
        retry: false,
        queryFn: async () =>
            (await unwrap(api.GET('/me/recognized-devices'))).data,
    });
    const refresh = () => {
        void queryClient.invalidateQueries({
            queryKey: qk.recognizedDevices(ws.id),
        });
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

    const forget = useMutation({
        mutationFn: (id: string) =>
            unwrapEmpty(
                api.DELETE('/me/recognized-devices/{recognizedDeviceId}', {
                    params: { path: { recognizedDeviceId: id } },
                }),
            ),
        ...done(t('settings.recognized.forgotten')),
    });

    const confirm = (title: string, action: string, run: () => void) =>
        Alert.alert(title, undefined, [
            { text: t('common.cancel'), style: 'cancel' },
            { text: action, style: 'destructive', onPress: run },
        ]);
    const askDevice = (d: Device) =>
        confirm(
            t('settings.revokeDeviceConfirm', { name: d.name }),
            t('settings.revoke'),
            () => revokeDevice.mutate(d.id),
        );
    const askSession = (s: Session) =>
        confirm(t('settings.revokeSessionConfirm'), t('settings.revoke'), () =>
            revokeSession.mutate(s.id),
        );

    const nameOf = (d: Recognized) =>
        d.label ||
        t(
            d.kind === 'mobile'
                ? 'settings.recognized.app'
                : 'settings.unknownBrowser',
        );
    const askForget = (d: Recognized) =>
        confirm(
            t('settings.recognized.forgetConfirm', { name: nameOf(d) }),
            t('settings.recognized.forget'),
            () => forget.mutate(d.id),
        );

    const loaded = Boolean(devices.data || sessions.data);
    const browsers = browserSessions(sessions.data ?? []);
    const hasOthers = browsers.some((s) => !s.current);
    const rows: Row[] = loaded
        ? [
              { kind: 'header', key: 'h-app', title: t('settings.appDevices') },
              ...(devices.data ?? []).map((d) => ({
                  kind: 'device' as const,
                  key: `d-${d.id}`,
                  device: d,
              })),
              {
                  kind: 'header',
                  key: 'h-web',
                  title: t('settings.browserSessions'),
              },
              ...(browsers.length === 0
                  ? [
                        {
                            kind: 'empty' as const,
                            key: 'e-web',
                            title: t('settings.noSessions'),
                        },
                    ]
                  : browsers.map((s) => ({
                        kind: 'session' as const,
                        key: `s-${s.id}`,
                        session: s,
                    }))),
              ...(recognized.data?.length
                  ? [
                        {
                            kind: 'header' as const,
                            key: 'h-known',
                            title: t('settings.recognized.title'),
                        },
                        {
                            kind: 'hint' as const,
                            key: 'i-known',
                            title: t('settings.recognized.hint'),
                        },
                        ...recognized.data.map((d) => ({
                            kind: 'recognized' as const,
                            key: `r-${d.id}`,
                            device: d,
                        })),
                    ]
                  : []),
              { kind: 'footer', key: 'footer' },
          ]
        : [];

    const signedIn = (o: {
        testID: string;
        icon: typeof Globe;
        iconColor: string;
        title: string;
        subtitle: string;
        current: boolean;
        onRevoke: () => void;
        /** What ending it is called; `always`: this device too. */
        action?: string;
        always?: boolean;
    }) => {
        const fixed = o.current && !o.always;
        const action = o.action ?? t('settings.revoke');
        const actions: SwipeAction[] = fixed
            ? []
            : [
                  {
                      key: 'revoke',
                      label: action,
                      icon: LogOut,
                      color: colors.danger,
                      onPress: o.onRevoke,
                  },
              ];
        const Icon = o.icon;
        return (
            <SwipeCell trailing={actions}>
                <ContextMenu
                    title={o.title}
                    items={[
                        {
                            id: 'revoke',
                            title: action,
                            icon: 'rectangle.portrait.and.arrow.right',
                            destructive: true,
                            hidden: fixed,
                        },
                    ]}
                    onSelect={() => {
                        if (!fixed) o.onRevoke();
                    }}
                >
                    {({ onLongPress }) => (
                        <Cell
                            testID={o.testID}
                            title={o.title}
                            subtitle={o.subtitle}
                            leading={
                                <View
                                    style={{ width: 40, alignItems: 'center' }}
                                >
                                    <Icon color={o.iconColor} size={24} />
                                </View>
                            }
                            meta={o.current ? t('settings.current') : undefined}
                            metaAccent={o.current}
                            onLongPress={fixed ? undefined : onLongPress}
                            accessibilityLabel={`${o.title}, ${o.subtitle}`}
                            accessibilityActions={actions.map((a) => ({
                                name: a.key,
                                label: a.label,
                            }))}
                            onAccessibilityAction={() => {
                                if (!fixed) o.onRevoke();
                            }}
                        />
                    )}
                </ContextMenu>
            </SwipeCell>
        );
    };

    const render = (r: Row) => {
        switch (r.kind) {
            case 'header':
                return (
                    <Text
                        role="heading"
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            {
                                color: colors.textMuted,
                                textTransform:
                                    Platform.OS === 'ios'
                                        ? 'uppercase'
                                        : 'none',
                                paddingHorizontal: spacing.lg,
                                paddingTop: spacing.xl,
                                paddingBottom: spacing.sm,
                            },
                        ]}
                    >
                        {beforeUppercase(r.title, locale)}
                    </Text>
                );
            case 'hint':
            case 'empty':
                return (
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            {
                                color: colors.textMuted,
                                paddingHorizontal: spacing.lg,
                            },
                        ]}
                    >
                        {r.title}
                    </Text>
                );
            case 'device': {
                const d = r.device;
                return signedIn({
                    testID: `device-${d.id}`,
                    icon: /ipad|tablet/i.test(d.name) ? Tablet : Smartphone,
                    iconColor: colors.primary,
                    title: d.current
                        ? `${d.name} · ${t('settings.thisDevice')}`
                        : d.name,
                    subtitle: `${t('settings.deviceMeta', {
                        os: d.os_version || d.platform,
                        version: d.app_version || '–',
                    })} · ${
                        d.push ? t('settings.pushOn') : t('settings.pushOff')
                    }\n${t('settings.lastActive', {
                        time: formatWhen(d.last_seen_at, intl),
                    })}`,
                    current: d.current,
                    onRevoke: () => askDevice(d),
                });
            }
            case 'session': {
                const s = r.session;
                return signedIn({
                    testID: `session-${s.id}`,
                    icon: Globe,
                    iconColor: colors.textMuted,
                    title:
                        describeUserAgent(s.user_agent) ??
                        t('settings.unknownBrowser'),
                    subtitle: [
                        s.ip,
                        t('settings.lastActive', {
                            time: formatWhen(s.last_seen_at, intl),
                        }),
                    ]
                        .filter(Boolean)
                        .join(' · '),
                    current: s.current,
                    onRevoke: () => askSession(s),
                });
            }
            case 'recognized': {
                const d = r.device;
                return signedIn({
                    testID: `recognized-${d.id}`,
                    icon: d.kind === 'mobile' ? Smartphone : Globe,
                    iconColor: colors.textMuted,
                    title: nameOf(d),
                    subtitle: t('settings.recognized.lastUsed', {
                        time: formatWhen(d.last_used_at, intl),
                        until: new Date(d.expires_at).toLocaleDateString(intl),
                    }),
                    current: d.current,
                    always: true,
                    action: t('settings.recognized.forget'),
                    onRevoke: () => askForget(d),
                });
            }
            case 'footer':
                return (
                    <View style={{ padding: spacing.lg, gap: spacing.md }}>
                        {hasOthers ? (
                            <SheetButton
                                testID="sessions-revoke-others"
                                label={t('settings.revokeOthers')}
                                destructive
                                loading={revokeOthers.isPending}
                                onPress={() =>
                                    confirm(
                                        t('settings.revokeOthersConfirm'),
                                        t('settings.revokeOthers'),
                                        () => revokeOthers.mutate(),
                                    )
                                }
                            />
                        ) : null}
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
                            {ws.host}
                        </Text>
                    </View>
                );
        }
    };

    return (
        <SettingsPage
            title={t('settings.devices')}
            testID="settings-devices-screen"
        >
            <NativeList<Row>
                query={{
                    isPending: devices.isPending || sessions.isPending,
                    isError: !loaded && (devices.isError || sessions.isError),
                    error: devices.error ?? sessions.error,
                    data: loaded ? rows : undefined,
                    isRefetching: devices.isRefetching || sessions.isRefetching,
                    refetch: refresh,
                }}
                data={rows}
                keyExtractor={(r) => r.key}
                getItemType={(r) => r.kind}
                separatorInset={null}
                empty={{ title: t('settings.noSessions') }}
                renderItem={({ item }) => render(item)}
            />
        </SettingsPage>
    );
}
