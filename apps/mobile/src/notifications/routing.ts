import { useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';

import { unwrap } from '@/api/client';
import { qk } from '@/api/keys';
import { clientFor, useApi } from '@/api/use-api';
import { useI18n } from '@/i18n/i18n';
import { parsePushData, routeForPath } from '@/navigation/deep-links';
import { useWorkspaces } from '@/workspace/workspaces';

import { configureNotifications, syncDevice } from './push';

/**
 * Push messages in the signed-in shell: the Android channel, the device's
 * push token (refreshed on every start), and taps on a notification, which
 * open the right workspace and screen and mark the notification read.
 */
export function usePushRouting() {
    const router = useRouter();
    const { t, locale, intl } = useI18n();
    const { api, ws } = useApi();
    const { workspaces, switchTo } = useWorkspaces();
    const queryClient = useQueryClient();
    const handled = useRef(new Set<string>());
    const last = Notifications.useLastNotificationResponse();

    useEffect(() => {
        void configureNotifications(t('notifications.channelName'));
    }, [t]);

    useEffect(() => {
        void syncDevice(api, locale).catch(() => undefined);
    }, [api, locale]);

    useEffect(() => {
        if (!last) return;
        const id = last.notification.request.identifier;
        if (handled.current.has(id)) return;
        handled.current.add(id);
        const data = parsePushData(last.notification.request.content.data);
        if (!data) return;
        const target =
            workspaces.find(
                (w) => w.tenantId === data.tenant_id && w.signedIn,
            ) ?? ws;
        if (target.id !== ws.id) switchTo(target.id);
        if (data.notification_id) {
            const client = clientFor(target, intl);
            void unwrap(
                client.POST('/notifications/{notificationId}/read', {
                    params: { path: { notificationId: data.notification_id } },
                }),
            )
                .then(() =>
                    queryClient.invalidateQueries({
                        queryKey: qk.notifications(target.id),
                    }),
                )
                .catch(() => undefined);
        }
        const route = routeForPath(data.path);
        // After a workspace switch the shell remounts; navigate after it.
        setTimeout(
            () => router.push(route.href as never, { withAnchor: true }),
            target.id !== ws.id ? 350 : 0,
        );
    }, [last, workspaces, ws, switchTo, intl, queryClient, router]);
}
