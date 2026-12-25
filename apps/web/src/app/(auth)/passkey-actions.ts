'use server';

import { landingPath } from '@/lib/server/landing';
import { api } from '@/lib/server/api';
import { runAction, safeNext } from '@/lib/server/actions';
import { clearMfaToken, setSessionToken } from '@/lib/server/session';
import type { ActionResult, Schemas } from '@/lib/types';
import { workspaceId } from '@/lib/workspace-link';

type Options = Schemas['PasskeyOptions'];

/** Starts a usernameless passkey sign-in (workspace or admin panel). */
export async function startPasskeyLoginAction(
    platform: boolean,
): Promise<ActionResult<Options>> {
    return runAction(
        async () =>
            (
                await api<Options>(
                    platform
                        ? '/platform/auth/passkey/options'
                        : '/auth/passkey/options',
                    { method: 'POST', auth: 'none' },
                )
            ).data,
    );
}

/**
 * Completes it with the authenticator's answer and opens the session; a
 * passkey is both factors, so no code step follows. It answers where to go
 * instead of redirecting: a redirect rejects the action's promise in the
 * browser, and the page then showed a failure until the panel opened.
 */
export async function finishPasskeyLoginAction(
    ceremonyToken: string,
    credential: Record<string, unknown>,
    next: string,
    workspace?: string,
): Promise<ActionResult<{ to: string }>> {
    const body = { ceremony_token: ceremonyToken, credential };
    const ws = workspaceId(workspace ?? '');
    const res = await runAction(
        async () =>
            (
                await api<Schemas['SessionCreated']>('/auth/passkey/login', {
                    method: 'POST',
                    auth: 'none',
                    workspace: ws,
                    body: ws ? { ...body, workspace: ws } : body,
                })
            ).data,
    );
    if (!res.ok) return res;
    await setSessionToken(res.data.session_token, res.data.expires_at, false);
    await clearMfaToken();
    return {
        ok: true,
        data: { to: await landingPath(res.data.session_token, safeNext(next)) },
    };
}
