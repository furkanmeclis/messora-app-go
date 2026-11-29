'use server';

import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import type { ActionResult, Schemas } from '@/lib/types';

type Decision = Schemas['OAuthConsentDecision'];

/**
 * Approves or denies an AI client's authorization request; the browser
 * then goes to the returned address (the client's redirect URI with a
 * code, or with error=access_denied).
 */
export async function decideConsentAction(
    decision: Decision,
): Promise<ActionResult<{ redirect_url: string }>> {
    return runAction(
        async () =>
            (
                await api<{ redirect_url: string }>('/oauth/consent', {
                    method: 'POST',
                    body: decision,
                })
            ).data,
    );
}
