import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ChevronsUpDown, LogIn, Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { unwrap } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { qk } from '@/api/keys';
import { clientFor } from '@/api/use-api';
import { useAuthActions } from '@/auth/use-auth';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import {
    Avatar,
    MAX_FONT_SCALE,
    NativeSheet,
    SheetRow,
    systemType,
    useToast,
} from '@/ui/kit';
import { MessoraMark } from '@/ui/logo';
import { useWorkspaceBrand } from '@/workspace/brand';
import { useWorkspaces, type Workspace } from '@/workspace/workspaces';

/** A workspace's logo, or its initials (the Messora mark without one). */
export function WorkspaceAvatar({
    ws,
    size = 36,
}: {
    ws: Pick<Workspace, 'name' | 'logoUrl'>;
    size?: number;
}) {
    const { radius } = useTheme();
    if (ws.logoUrl)
        return (
            <Image
                source={{ uri: ws.logoUrl }}
                style={{ width: size, height: size, borderRadius: radius.md }}
                contentFit="contain"
                accessibilityLabel={ws.name}
            />
        );
    return <Avatar name={ws.name} size={size} />;
}

/** The active workspace's logo, or the Messora mark. */
export function WorkspaceLogo({ size = 32 }: { size?: number }) {
    const { active } = useWorkspaces();
    const brand = useWorkspaceBrand(active);
    const { radius } = useTheme();
    if (brand?.logoUri)
        return (
            <Image
                source={{ uri: brand.logoUri }}
                style={{ width: size, height: size, borderRadius: radius.md }}
                contentFit="contain"
                accessibilityLabel={brand.name}
            />
        );
    return <MessoraMark size={size} />;
}

/**
 * The current workspace with a picker to switch, add or remove one. The
 * picker also lists the account's other workspaces at the same host
 * (memberships), which open with a session of their own. `compact` shows
 * the logo only (the navigation rail).
 */
export function WorkspaceSwitcher({ compact = false }: { compact?: boolean }) {
    const t = useT();
    const router = useRouter();
    const toast = useToast();
    const { colors, spacing } = useTheme();
    const { workspaces, active, switchTo } = useWorkspaces();
    const { switchToMembership, signOut } = useAuthActions();
    const brand = useWorkspaceBrand(active);
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState<string | null>(null);
    const name = brand?.name ?? t('common.appName');

    const memberships = useQuery({
        queryKey: qk.memberships(active?.id ?? '-'),
        enabled: open && Boolean(active?.signedIn),
        staleTime: 60_000,
        queryFn: async () =>
            (await unwrap(clientFor(active!).GET('/me/memberships'))).data,
    });
    const others = (memberships.data ?? []).filter(
        (m) =>
            !m.current &&
            !workspaces.some((w) => w.tenantId === m.tenant.id && w.signedIn),
    );

    const confirmRemove = (ws: Workspace) =>
        Alert.alert(
            t('workspace.removeConfirm', { name: ws.name }),
            undefined,
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('common.remove'),
                    style: 'destructive',
                    onPress: () => {
                        void signOut(ws, { forget: true }).then(() =>
                            toast.show(
                                t('workspace.removed', { name: ws.name }),
                                'success',
                            ),
                        );
                    },
                },
            ],
        );

    const pick = (ws: Workspace) => {
        setOpen(false);
        if (!ws.signedIn) {
            router.push({
                pathname: '/sign-in',
                params: { origin: ws.origin },
            });
            return;
        }
        switchTo(ws.id);
    };

    const openMembership = async (tenantId: string, label: string) => {
        if (!active) return;
        setBusy(tenantId);
        try {
            const ws = await switchToMembership(active, tenantId);
            switchTo(ws.id);
            setOpen(false);
            toast.show(t('auth.switched', { name: label }), 'success');
        } catch (err) {
            toast.show(errorMessage(t, err), 'error');
        } finally {
            setBusy(null);
        }
    };

    return (
        <>
            <Pressable
                testID="workspace-switcher"
                role="button"
                accessibilityLabel={`${t('workspace.current')}: ${name}`}
                accessibilityHint={t('workspace.switcher')}
                onPress={() => setOpen(true)}
                style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    padding: spacing.sm,
                    borderRadius: 10,
                    opacity: pressed ? 0.6 : 1,
                    justifyContent: compact ? 'center' : 'flex-start',
                })}
            >
                <WorkspaceLogo size={compact ? 36 : 40} />
                {!compact ? (
                    <>
                        <View style={{ flex: 1 }}>
                            <Text
                                numberOfLines={1}
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.headline,
                                    { color: colors.text },
                                ]}
                            >
                                {name}
                            </Text>
                            {active ? (
                                <Text
                                    numberOfLines={1}
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.footnote,
                                        { color: colors.textMuted },
                                    ]}
                                >
                                    {active.user?.email ?? active.host}
                                </Text>
                            ) : null}
                        </View>
                        <ChevronsUpDown color={colors.textMuted} size={16} />
                    </>
                ) : null}
            </Pressable>
            <NativeSheet
                visible={open}
                onClose={() => setOpen(false)}
                size="half"
                title={t('workspace.switcher')}
            >
                <ScrollView
                    contentContainerStyle={{ paddingBottom: spacing.xl }}
                >
                    {workspaces.map((ws) => {
                        const current = ws.id === active?.id;
                        return (
                            <SheetRow
                                key={ws.id}
                                testID={`workspace-${ws.slug ?? ws.host}`}
                                title={ws.name}
                                subtitle={
                                    ws.signedIn
                                        ? [ws.user?.email, ws.host]
                                              .filter(Boolean)
                                              .join(' · ')
                                        : t('auth.signInAgain')
                                }
                                checked={current}
                                leading={<WorkspaceAvatar ws={ws} />}
                                trailing={
                                    <View
                                        style={{
                                            flexDirection: 'row',
                                            alignItems: 'center',
                                            gap: spacing.md,
                                        }}
                                    >
                                        {!current && !ws.signedIn ? (
                                            <LogIn
                                                color={colors.textMuted}
                                                size={18}
                                            />
                                        ) : null}
                                        <Pressable
                                            testID={`workspace-remove-${ws.slug ?? ws.host}`}
                                            role="button"
                                            accessibilityLabel={`${t('common.remove')} ${ws.name}`}
                                            hitSlop={12}
                                            onPress={() => confirmRemove(ws)}
                                        >
                                            <Trash2
                                                color={colors.textMuted}
                                                size={18}
                                            />
                                        </Pressable>
                                    </View>
                                }
                                onPress={() => pick(ws)}
                            />
                        );
                    })}
                    {others.length > 0 ? (
                        <Text
                            role="heading"
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.footnote,
                                {
                                    color: colors.textMuted,
                                    textTransform: 'uppercase',
                                    paddingHorizontal: spacing.lg,
                                    paddingTop: spacing.md,
                                    paddingBottom: spacing.xs,
                                },
                            ]}
                        >
                            {t('auth.otherWorkspaces')}
                        </Text>
                    ) : null}
                    {others.map((m) => (
                        <SheetRow
                            key={m.tenant.id}
                            title={m.tenant.name}
                            subtitle={
                                busy === m.tenant.id
                                    ? t('auth.switching', {
                                          name: m.tenant.name,
                                      })
                                    : m.role.name
                            }
                            leading={
                                <WorkspaceAvatar
                                    ws={{
                                        name: m.tenant.name,
                                        logoUrl: m.tenant.logo_url,
                                    }}
                                />
                            }
                            onPress={() =>
                                void openMembership(m.tenant.id, m.tenant.name)
                            }
                        />
                    ))}
                    <SheetRow
                        testID="workspace-add"
                        title={t('workspace.add')}
                        leading={
                            <View
                                style={{
                                    width: 36,
                                    height: 36,
                                    borderRadius: 18,
                                    backgroundColor: colors.primarySoft,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                }}
                            >
                                <Plus color={colors.primary} size={18} />
                            </View>
                        }
                        onPress={() => {
                            setOpen(false);
                            router.push('/workspace/add');
                        }}
                    />
                </ScrollView>
            </NativeSheet>
        </>
    );
}
