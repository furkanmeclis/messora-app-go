'use server';

import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import type { ActionResult, Schemas } from '@/lib/types';

/**
 * Approves or refuses ClickFix's connect request; the browser then goes to
 * ClickFix's registered return address.
 */
export async function decideClickfixAction(
    decision: Schemas['ClickfixConnectDecision'],
): Promise<ActionResult<{ redirect_url: string }>> {
    return runAction(
        async () =>
            (
                await api<{ redirect_url: string }>('/clickfix/connect', {
                    method: 'POST',
                    body: decision,
                })
            ).data,
    );
}
