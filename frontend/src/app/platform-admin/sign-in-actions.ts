'use server';

import { revalidatePath } from 'next/cache';
import { runAction } from '@/lib/server/actions';
import { papi } from '@/lib/server/platform';
import { getT } from '@/i18n/server';
import type { ActionResult, Schemas } from '@/lib/types';

/*
 * GitHub and Google sign-in (Phase 18 P7): the platform admin's settings.
 * Client secrets are write-only; the API answers whether each is set.
 */

type Settings = Schemas['PlatformSignInSettings'];

export async function updateSignInSettingsAction(
    body: Schemas['UpdatePlatformSignInSettingsRequest'],
): Promise<ActionResult<Settings>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<Settings>('/platform/settings/sign-in', {
                    method: 'PATCH',
                    body,
                })
            ).data,
        t('signin.admin.saved'),
    );
    revalidatePath('/platform-admin', 'layout');
    return r;
}
