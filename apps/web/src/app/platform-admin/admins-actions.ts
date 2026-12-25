'use server';

import { revalidatePath } from 'next/cache';
import { dictionaries } from '@/i18n/messages';
import { runAction } from '@/lib/server/actions';
import { ApiError } from '@/lib/server/api';
import { papi } from '@/lib/server/platform';
import { newAdminProblem } from '@/lib/platform-admins';
import type { ActionResult, Schemas } from '@/lib/types';

/*
 * Server actions of the platform admins page: add and remove a platform
 * admin, let one reset two-factor sign-in, each with a reason and a current code from the acting admin's
 * authenticator app.
 */

function refresh() {
    revalidatePath('/platform-admin/settings/admins');
}

/**
 * Whether the account at email can become an admin, before a code is asked
 * for (a code works only once). The API decides again when it grants.
 */
export async function checkNewAdminAction(
    email: string,
): Promise<ActionResult> {
    return runAction(async () => {
        const users = await papi<Schemas['PlatformUser'][]>(
            `/platform/users?${new URLSearchParams({ q: email.trim().slice(0, 100), limit: '100' })}`,
        );
        const problem = newAdminProblem(email, users.data);
        if (problem) {
            // English shows the error's own message, as it does for the API's.
            const text = dictionaries.en.errors[problem];
            throw new ApiError(409, problem, text, '');
        }
        return undefined;
    });
}

export async function grantPlatformAdminAction(
    email: string,
    reason: string,
    code: string,
): Promise<ActionResult<Schemas['PlatformAdminAccount']>> {
    const r = await runAction(
        async () =>
            (
                await papi<Schemas['PlatformAdminAccount']>(
                    '/platform/admins',
                    {
                        method: 'POST',
                        body: {
                            email: email.trim(),
                            reason: reason.trim(),
                            code,
                        },
                    },
                )
            ).data,
    );
    if (r.ok) refresh();
    return r;
}

export async function revokePlatformAdminAction(
    id: string,
    reason: string,
    code: string,
): Promise<ActionResult> {
    const r = await runAction(() =>
        papi(`/platform/admins/${encodeURIComponent(id)}/revoke`, {
            method: 'POST',
            body: { reason: reason.trim(), code },
        }).then(() => undefined),
    );
    if (r.ok) refresh();
    return r;
}

/** Gives or takes the permission to reset two-factor sign-in. */
export async function setResetPermissionAction(
    id: string,
    allowed: boolean,
    reason: string,
    code: string,
): Promise<ActionResult> {
    const r = await runAction(() =>
        papi(
            `/platform/admins/${encodeURIComponent(id)}/two-factor-reset-permission`,
            { method: 'PUT', body: { allowed, reason: reason.trim(), code } },
        ).then(() => undefined),
    );
    if (r.ok) refresh();
    return r;
}
