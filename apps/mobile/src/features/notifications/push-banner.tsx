import { BellOff, BellRing } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, View } from 'react-native';

import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import {
    pushPermission,
    requestPushPermission,
    syncDevice,
    type PushPermission,
} from '@/notifications/push';
import { Banner, Button } from '@/ui';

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
 * Asks for push permission where it matters (the notification center and
 * its settings). Granted: the device's token goes to the workspace at once.
 * Denied for good: the system settings are the only way back.
 */
export function PushPermissionBanner({
    compact = false,
}: {
    compact?: boolean;
}) {
    const { t, locale } = useI18n();
    const { api } = useApi();
    const { spacing } = useTheme();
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
    return (
        <View
            style={{
                paddingHorizontal: spacing.lg,
                paddingTop: compact ? 0 : spacing.sm,
            }}
        >
            <Banner
                testID="push-banner"
                tone={denied ? 'warning' : 'info'}
                icon={denied ? BellOff : BellRing}
                title={
                    denied
                        ? t('notifications.pushDeniedTitle')
                        : t('notifications.pushOffTitle')
                }
                body={
                    denied
                        ? t('notifications.pushDeniedBody')
                        : t('notifications.pushOffBody')
                }
                action={
                    <Button
                        testID="push-banner-action"
                        label={
                            denied
                                ? t('notifications.pushOpenSettings')
                                : t('notifications.pushTurnOn')
                        }
                        variant="secondary"
                        loading={busy}
                        onPress={
                            denied ? () => void Linking.openSettings() : ask
                        }
                    />
                }
            />
        </View>
    );
}
