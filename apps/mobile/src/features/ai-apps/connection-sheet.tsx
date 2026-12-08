import {
    CalendarCheck,
    Clock,
    Globe,
    Hash,
    UserRound,
} from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey, Translate } from '@/i18n/translate';
import {
    GroupBox,
    MAX_FONT_SCALE,
    NativeSheet,
    Notice,
    Pill,
    SheetButton,
    SheetInfo,
    systemType,
    useToast,
} from '@/ui/kit';

import { useDisconnect, type AiConnection } from './api';
import { appName, BrandLogo } from './brand-logo';

/** A tool pack's name; one of a newer API shows its key. */
export function packName(t: Translate, key: string): string {
    const k = `aiApps.packs.${key}.name` as MessageKey;
    const s = t(k);
    return s === k ? key : s;
}

/** One connected app: who it is, what it may use, and disconnecting it. */
export function ConnectionSheet({
    connection,
    showMember,
    onClose,
}: {
    connection: AiConnection | null;
    showMember: boolean;
    onClose: () => void;
}) {
    const { t, intl } = useI18n();
    const toast = useToast();
    const { colors, spacing } = useTheme();
    const disconnect = useDisconnect();
    const [last, setLast] = useState<AiConnection | null>(null);
    if (connection && connection !== last) setLast(connection);
    const c = connection ?? last;
    if (!c) return null;
    const name = appName(c.client.brand, c.client.name);
    const confirm = () =>
        Alert.alert(
            t('aiApps.confirmTitle', { app: name }),
            t('aiApps.confirmBody'),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('aiApps.disconnect'),
                    style: 'destructive',
                    onPress: () =>
                        disconnect.mutate(c.id, {
                            onSuccess: () => {
                                toast.show(t('aiApps.disconnected'), 'success');
                                onClose();
                            },
                        }),
                },
            ],
        );
    return (
        <NativeSheet
            testID="ai-apps-connection"
            visible={connection !== null}
            onClose={() => {
                disconnect.reset();
                onClose();
            }}
            title={name}
            error={
                disconnect.isError ? errorMessage(t, disconnect.error) : null
            }
            footer={
                c.revoked_at ? undefined : (
                    <SheetButton
                        testID="ai-apps-disconnect"
                        destructive
                        label={t('aiApps.disconnect')}
                        loading={disconnect.isPending}
                        onPress={confirm}
                    />
                )
            }
        >
            <View style={{ alignItems: 'center' }}>
                <BrandLogo
                    brand={c.client.brand}
                    warn={!c.client.verified}
                    size={64}
                />
            </View>
            {c.client.verified ? null : (
                <Notice
                    tone="warning"
                    title={t('aiApps.unverified')}
                    body={t('aiApps.unverifiedBody')}
                />
            )}
            <View style={{ gap: spacing.sm }}>
                <Text
                    role="heading"
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.subhead, { color: colors.textMuted }]}
                >
                    {t('aiApps.may')}
                </Text>
                <View
                    style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        gap: spacing.xs,
                    }}
                >
                    {c.scopes.map((s) => (
                        <Pill key={s} tone="primary" label={packName(t, s)} />
                    ))}
                </View>
            </View>
            <GroupBox padded={false}>
                {showMember ? (
                    <SheetInfo
                        icon={UserRound}
                        label={t('aiApps.facts.member')}
                        value={`${c.user.name} · ${c.user.email}`}
                    />
                ) : null}
                <SheetInfo
                    icon={CalendarCheck}
                    label={t('aiApps.facts.since')}
                    value={formatWhen(c.created_at, intl)}
                />
                <SheetInfo
                    icon={Clock}
                    label={t('aiApps.facts.used')}
                    value={
                        c.last_used_at
                            ? formatWhen(c.last_used_at, intl)
                            : t('aiApps.neverUsed')
                    }
                />
                <SheetInfo
                    icon={Hash}
                    label={t('aiApps.facts.calls')}
                    value={c.tool_calls.toLocaleString(intl)}
                />
                <SheetInfo
                    icon={Globe}
                    label={t('aiApps.facts.host')}
                    value={c.client.redirect_host}
                />
            </GroupBox>
        </NativeSheet>
    );
}
