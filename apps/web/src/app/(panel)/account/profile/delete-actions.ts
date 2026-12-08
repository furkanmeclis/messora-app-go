'use server';

import { redirect } from 'next/navigation';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import { clearSession } from '@/lib/server/session';
import type { ActionResult, Schemas } from '@/lib/types';

/**
 * Schedules the deletion of the signed-in person's account. The API ends
 * every session, so on success the cookies are cleared and the person
 * lands on the sign-in page, which explains how to cancel.
 */
export async function requestAccountDeletionAction(
    body: Schemas['AccountDeletionRequest'],
): Promise<ActionResult<Schemas['AccountDeletion']>> {
    const r = await runAction(
        async () =>
            (
                await api<Schemas['AccountDeletion']>('/me/account-deletion', {
                    method: 'POST',
                    body,
                })
            ).data,
    );
    if (!r.ok) return r;
    await clearSession();
    redirect('/login?account_deleted=1');
}
