'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import { getT } from '@/i18n/server';
import type { ActionResult, Schemas } from '@/lib/types';

/** Saves the user's notification preferences. */
export async function savePreferencesAction(
    body: Schemas['NotificationPreferencesInput'],
): Promise<ActionResult<Schemas['NotificationPreferences']>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['NotificationPreferences']>(
                    '/me/notification-preferences',
                    { method: 'PUT', body },
                )
            ).data,
        t('notifications.prefs.saved'),
    );
    revalidatePath('/account/notifications');
    return res;
}

/** Saves the workspace's default notifications (settings.update). */
export async function saveDefaultsAction(
    body: Schemas['NotificationDefaultsInput'],
): Promise<ActionResult<Schemas['NotificationDefaults']>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await api<Schemas['NotificationDefaults']>(
                    '/settings/notifications',
                    { method: 'PUT', body },
                )
            ).data,
        t('notifications.workspace.saved'),
    );
    revalidatePath('/settings/notifications');
    return res;
}

/** Registers this browser's push subscription. */
export async function addPushDeviceAction(
    body: Schemas['PushSubscriptionInput'],
): Promise<ActionResult<Schemas['PushSubscription']>> {
    const res = await runAction(
        async () =>
            (
                await api<Schemas['PushSubscription']>(
                    '/me/push-subscriptions',
                    { method: 'POST', body },
                )
            ).data,
    );
    revalidatePath('/account/notifications');
    return res;
}

/** Stops push to one device. */
export async function removePushDeviceAction(
    id: string,
): Promise<ActionResult> {
    const t = await getT();
    const res = await runAction(async () => {
        await api(`/me/push-subscriptions/${encodeURIComponent(id)}`, {
            method: 'DELETE',
        });
        return undefined;
    }, t('notifications.push.removed'));
    revalidatePath('/account/notifications');
    return res;
}

/** Sends a test push to every device of the user. */
export async function testPushAction(): Promise<
    ActionResult<{ sent: number; failed: number }>
> {
    return runAction(
        async () =>
            (
                await api<{ sent: number; failed: number }>(
                    '/me/push-subscriptions/test',
                    { method: 'POST' },
                )
            ).data,
    );
}
