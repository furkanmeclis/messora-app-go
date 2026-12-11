import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import {
    AndroidImportance,
    AndroidNotificationVisibility,
} from 'expo-notifications';
import { Platform } from 'react-native';

import { unwrap, type ApiClient } from '@/api/client';
import { appVersion } from '@/auth/device';
import { widgetsEnabled } from '@/widgets/state';

/** The Android channel the API names in every push (ChannelID). */
export const ANDROID_CHANNEL = 'notifications';

let configured = false;

/**
 * Foreground presentation and the Android channel. Called once at start;
 * the channel's name follows the app language.
 */
export async function configureNotifications(channelName: string) {
    if (!configured) {
        configured = true;
        Notifications.setNotificationHandler({
            // While the app is open, new customer messages slide in as the
            // app's own banner (InAppMessageBanner); the system banner would
            // show them twice. They still go to the notification list.
            handleNotification: async (n) => ({
                shouldShowBanner:
                    (n.request.content.data as { kind?: unknown } | undefined)
                        ?.kind !== 'conversation_message',
                shouldShowList: true,
                shouldPlaySound: false,
                shouldSetBadge: true,
            }),
        });
    }
    if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL, {
            name: channelName,
            importance: AndroidImportance.HIGH,
            vibrationPattern: [0, 180, 120, 180],
            lightColor: '#4B4AD6',
            lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
            showBadge: true,
        }).catch(() => undefined);
    }
}

export type PushPermission = 'granted' | 'denied' | 'undetermined';

export async function pushPermission(): Promise<PushPermission> {
    const p = await Notifications.getPermissionsAsync();
    if (p.granted) return 'granted';
    return p.canAskAgain ? 'undetermined' : 'denied';
}

export async function requestPushPermission(): Promise<PushPermission> {
    const p = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowBadge: true, allowSound: true },
    });
    if (p.granted) return 'granted';
    return p.canAskAgain ? 'undetermined' : 'denied';
}

/** The Expo push token, or null (simulator, no permission, no project). */
export async function expoPushToken(): Promise<string | null> {
    if (!Device.isDevice) return null;
    if ((await pushPermission()) !== 'granted') return null;
    const projectId = (
        Constants.expoConfig?.extra as
            { eas?: { projectId?: string } } | undefined
    )?.eas?.projectId;
    if (!projectId) return null;
    try {
        const t = await Notifications.getExpoPushTokenAsync({ projectId });
        return t.data;
    } catch {
        return null;
    }
}

/**
 * Tells the workspace about this device: app version, language, the push
 * token (null removes it, e.g. when permission was withdrawn) and whether
 * it shows home-screen widgets (then it gets silent widget_refresh pushes).
 */
export async function syncDevice(api: ApiClient, locale: string) {
    const token = await expoPushToken();
    // Omitted until the widgets showed data once: the server keeps its value.
    const widgets = (await widgetsEnabled().catch(() => false)) || undefined;
    await unwrap(
        api.PUT('/mobile/device', {
            body: {
                push_token: token,
                app_version: appVersion(),
                locale,
                os_version:
                    `${Device.osName ?? Platform.OS} ${Device.osVersion ?? ''}`
                        .trim()
                        .slice(0, 40),
                ...(widgets ? { widgets_enabled: true } : {}),
            },
        }),
    );
    return token;
}
