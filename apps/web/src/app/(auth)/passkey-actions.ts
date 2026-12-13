'use server';

import { redirect } from 'next/navigation';
import { api } from '@/lib/server/api';
import { runAction, safeNext } from '@/lib/server/actions';
import {
    clearMfaToken,
    setPlatformToken,
    setSessionToken,
} from '@/lib/server/session';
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
 * passkey is both factors, so no code step follows.
 */
export async function finishPasskeyLoginAction(
    platform: boolean,
    ceremonyToken: string,
    credential: Record<string, unknown>,
    next: string,
    workspace?: string,
): Promise<ActionResult> {
    const body = { ceremony_token: ceremonyToken, credential };
    if (platform) {
        const res = await runAction(
            async () =>
                (
                    await api<Schemas['PlatformSessionCreated']>(
                        '/platform/auth/passkey/login',
                        { method: 'POST', auth: 'none', body },
                    )
                ).data,
        );
        if (!res.ok) return res;
        await setPlatformToken(res.data.session_token);
        redirect(safeNext(next));
    }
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
    redirect(safeNext(next));
}
