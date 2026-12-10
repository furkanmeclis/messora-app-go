'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import { runAction } from '@/lib/server/actions';
import { papi } from '@/lib/server/platform';
import type { ActionResult, Schemas } from '@/lib/types';

/*
 * Server actions of the platform admins page: add and remove a platform
 * admin, each confirmed with a current code from the acting admin's
 * authenticator app.
 */

function refresh() {
    revalidatePath('/platform-admin/settings/admins');
}

export async function grantPlatformAdminAction(
    email: string,
    code: string,
): Promise<ActionResult<Schemas['PlatformAdminAccount']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<Schemas['PlatformAdminAccount']>(
                    '/platform/admins',
                    { method: 'POST', body: { email: email.trim(), code } },
                )
            ).data,
        t('admin.admins.added', { email: email.trim() }),
    );
    refresh();
    return r;
}

export async function revokePlatformAdminAction(
    id: string,
    code: string,
): Promise<ActionResult> {
    const t = await getT();
    const r = await runAction(
        () =>
            papi(`/platform/admins/${encodeURIComponent(id)}/revoke`, {
                method: 'POST',
                body: { code },
            }).then(() => undefined),
        t('admin.admins.removed'),
    );
    refresh();
    return r;
}
