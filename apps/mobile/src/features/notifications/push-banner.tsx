import { BellOff, BellRing } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Text, View } from 'react-native';

import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import {
    pushPermission,
    requestPushPermission,
    syncDevice,
    type PushPermission,
} from '@/notifications/push';
import {
    FormItem,
    FormSection,
    MAX_FONT_SCALE,
    SheetButton,
    systemType,
} from '@/ui/kit';

/** The push permission, re-read whenever the app comes back. */
export function usePushPermission() {
    const [state, setState] = useState<PushPermission | null>(null);
    const refresh = useCallback(() => {
        pushPermission()
            .then(setState)
            .catch(() => setState('denied'));
    }, []);
    useEffect(() => {
        let alive = true;
        pushPermission()
            .then((s) => alive && setState(s))
            .catch(() => undefined);
        const sub = AppState.addEventListener('change', (s) => {
            if (s === 'active') refresh();
        });
        return () => {
            alive = false;
            sub.remove();
        };
    }, [refresh]);
    return { state, refresh, setState };
}

/**
 * What the push prompt shows and does: nothing once granted; ask (and
 * send the device's token to the workspace) while undecided; the system
 * settings once denied for good.
 */
function usePushPrompt() {
    const { t, locale } = useI18n();
    const { api } = useApi();
    const { state, setState } = usePushPermission();
    const [busy, setBusy] = useState(false);
    if (state === null || state === 'granted') return null;
    const denied = state === 'denied';
    const ask = () => {
        setBusy(true);
        requestPushPermission()
            .then(async (s) => {
                setState(s);
                if (s === 'granted')
                    await syncDevice(api, locale).catch(() => undefined);
            })
            .catch(() => undefined)
            .finally(() => setBusy(false));
    };
    return {
        denied,
        busy,
        title: denied
            ? t('notifications.pushDeniedTitle')
            : t('notifications.pushOffTitle'),
        body: denied
            ? t('notifications.pushDeniedBody')
            : t('notifications.pushOffBody'),
        action: denied
            ? t('notifications.pushOpenSettings')
            : t('notifications.pushTurnOn'),
        run: denied ? () => void Linking.openSettings() : ask,
    };
}

/**
 * Asks for push permission above the notification list (React Native):
 * an icon, a short note and one button.
 */
export function PushPermissionBanner() {
    const prompt = usePushPrompt();
    const { colors, spacing } = useTheme();
    if (!prompt) return null;
    const Icon = prompt.denied ? BellOff : BellRing;
    const tint = prompt.denied ? colors.warning : colors.primary;
    return (
        <View
            testID="push-banner"
            style={{
                marginHorizontal: spacing.lg,
                marginVertical: spacing.sm,
                padding: spacing.lg,
                gap: spacing.sm,
                borderRadius: 12,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
            }}
        >
            <View
                style={{
                    flexDirection: 'row',
                    gap: spacing.md,
                    alignItems: 'flex-start',
                }}
            >
                <Icon color={tint} size={22} />
                <View style={{ flex: 1, gap: 2 }}>
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[systemType.headline, { color: colors.text }]}
                    >
                        {prompt.title}
                    </Text>
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            { color: colors.textMuted },
                        ]}
                    >
                        {prompt.body}
                    </Text>
                </View>
            </View>
            <SheetButton
                testID="push-banner-action"
                label={prompt.action}
                plain
                loading={prompt.busy}
                onPress={prompt.run}
            />
        </View>
    );
}

/** The same prompt as a section of a native form (the settings screen). */
export function PushPermissionSection() {
    const prompt = usePushPrompt();
    const { colors } = useTheme();
    if (!prompt) return null;
    const Icon = prompt.denied ? BellOff : BellRing;
    return (
        <FormSection footer={prompt.body}>
            <FormItem
                testID="push-banner"
                title={prompt.title}
                leading={
                    <Icon
                        color={prompt.denied ? colors.warning : colors.primary}
                        size={20}
                    />
                }
            />
            <FormItem
                testID="push-banner-action"
                title={prompt.action}
                tone="accent"
                onPress={prompt.busy ? undefined : prompt.run}
            />
        </FormSection>
    );
}
