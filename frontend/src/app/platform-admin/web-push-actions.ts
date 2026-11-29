'use server';

import { revalidatePath } from 'next/cache';
import { runAction } from '@/lib/server/actions';
import { papi } from '@/lib/server/platform';
import { getT } from '@/i18n/server';
import type { ActionResult, Schemas } from '@/lib/types';

/** Saves the web push (VAPID) settings (Phase 18 P6). */
export async function updateWebPushAction(
    body: Schemas['PlatformWebPushInput'],
): Promise<ActionResult<Schemas['PlatformWebPush']>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await papi<Schemas['PlatformWebPush']>('/platform/web-push', {
                    method: 'PUT',
                    body,
                })
            ).data,
        t('notifications.admin.saved'),
    );
    revalidatePath('/platform-admin', 'layout');
    return res;
}
