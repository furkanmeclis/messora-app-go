import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Check, ChevronsUpDown, Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import {
    Avatar,
    ListRow,
    MessoraMark,
    PressableScale,
    Sheet,
    Text,
    useToast,
} from '@/ui';
import { useWorkspaceBrand } from '@/workspace/brand';
import { useWorkspaces } from '@/workspace/workspaces';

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
 * The current workspace with a picker to switch, add or remove one. `compact`
 * shows the logo only (the navigation rail).
 */
export function WorkspaceSwitcher({ compact = false }: { compact?: boolean }) {
    const t = useT();
    const router = useRouter();
    const toast = useToast();
    const { colors, spacing, radius } = useTheme();
    const { workspaces, active, switchTo, remove } = useWorkspaces();
    const brand = useWorkspaceBrand(active);
    const [open, setOpen] = useState(false);
    const name = brand?.name ?? t('common.appName');

    const confirmRemove = (host: string, label: string) =>
        Alert.alert(t('workspace.removeConfirm', { name: label }), undefined, [
            { text: t('common.cancel'), style: 'cancel' },
            {
                text: t('common.remove'),
                style: 'destructive',
                onPress: () => {
                    void remove(host).then(() =>
                        toast.show(
                            t('workspace.removed', { name: label }),
                            'success',
                        ),
                    );
                },
            },
        ]);

    return (
        <>
            <PressableScale
                testID="workspace-switcher"
                role="button"
                accessibilityLabel={`${t('workspace.current')}: ${name}`}
                accessibilityHint={t('workspace.switcher')}
                onPress={() => setOpen(true)}
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    padding: spacing.sm,
                    borderRadius: radius.lg,
                    justifyContent: compact ? 'center' : 'flex-start',
                }}
            >
                <WorkspaceLogo size={compact ? 36 : 32} />
                {!compact ? (
                    <>
                        <View style={{ flex: 1 }}>
                            <Text variant="bodyStrong" numberOfLines={1}>
                                {name}
                            </Text>
                            {active ? (
                                <Text
                                    variant="caption"
                                    color="textMuted"
                                    numberOfLines={1}
                                >
                                    {active.host}
                                </Text>
                            ) : null}
                        </View>
                        <ChevronsUpDown color={colors.textMuted} size={16} />
                    </>
                ) : null}
            </PressableScale>
            <Sheet
                visible={open}
                onClose={() => setOpen(false)}
                title={t('workspace.switcher')}
            >
                {workspaces.map((ws) => {
                    const current = ws.host === active?.host;
                    return (
                        <ListRow
                            key={ws.host}
                            title={ws.name}
                            subtitle={ws.host}
                            selected={current}
                            leading={<Avatar name={ws.name} size={36} />}
                            accessibilityHint={
                                current
                                    ? undefined
                                    : t('workspace.switchTo', { name: ws.name })
                            }
                            trailing={
                                <View
                                    style={{
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        gap: spacing.md,
                                    }}
                                >
                                    {current ? (
                                        <Check
                                            color={colors.primary}
                                            size={18}
                                        />
                                    ) : null}
                                    <PressableScale
                                        role="button"
                                        accessibilityLabel={`${t('common.remove')} ${ws.name}`}
                                        hitSlop={12}
                                        onPress={() =>
                                            confirmRemove(ws.host, ws.name)
                                        }
                                    >
                                        <Trash2
                                            color={colors.textMuted}
                                            size={18}
                                        />
                                    </PressableScale>
                                </View>
                            }
                            onPress={() => {
                                switchTo(ws.host);
                                setOpen(false);
                            }}
                        />
                    );
                })}
                <ListRow
                    testID="workspace-add"
                    title={t('workspace.add')}
                    leading={
                        <View
                            style={{
                                width: 36,
                                height: 36,
                                borderRadius: radius.full,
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
            </Sheet>
        </>
    );
}
