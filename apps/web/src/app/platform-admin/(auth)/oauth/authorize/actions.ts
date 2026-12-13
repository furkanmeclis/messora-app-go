'use server';

import { papi } from '@/lib/server/platform';
import { runAction } from '@/lib/server/actions';
import type { ActionResult, Schemas } from '@/lib/types';

/**
 * Approves or denies an AI client's request to use the admin MCP gate;
 * the browser then goes to the returned address.
 */
export async function decideAdminConsentAction(
    decision: Schemas['OAuthConsentDecision'],
): Promise<ActionResult<{ redirect_url: string }>> {
    return runAction(
        async () =>
            (
                await papi<{ redirect_url: string }>(
                    '/platform/oauth/consent',
                    { method: 'POST', body: decision },
                )
            ).data,
    );
}
