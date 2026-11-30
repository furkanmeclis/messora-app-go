'use server';

import { revalidatePath } from 'next/cache';
import { runAction } from '@/lib/server/actions';
import { papi } from '@/lib/server/platform';
import { getT } from '@/i18n/server';
import type { ActionResult, Schemas } from '@/lib/types';

/** Saves the mobile push (Expo) settings; the access token is write-only. */
export async function updateMobilePushAction(
    body: Schemas['PlatformMobilePushInput'],
): Promise<ActionResult<Schemas['PlatformMobilePush']>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            (
                await papi<Schemas['PlatformMobilePush']>(
                    '/platform/mobile-push',
                    { method: 'PUT', body },
                )
            ).data,
        t('notifications.mobileAdmin.saved'),
    );
    revalidatePath('/platform-admin', 'layout');
    return res;
}
