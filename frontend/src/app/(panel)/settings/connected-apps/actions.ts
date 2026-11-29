'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import type { ActionResult } from '@/lib/types';

/** Disconnects an AI client (the member's own, or anyone's for admins). */
export async function revokeConnectionAction(
    id: string,
): Promise<ActionResult> {
    const res = await runAction(
        () =>
            api(`/mcp/connections/${encodeURIComponent(id)}`, {
                method: 'DELETE',
            }).then(() => undefined),
        (await getT())('mcp.page.disconnected'),
    );
    revalidatePath('/settings/connected-apps');
    return res;
}
