'use server';

import { getT } from '@/i18n/server';
import { revalidatePath } from 'next/cache';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import type { ActionResult, Schemas } from '@/lib/types';
import { startOAuthBrowser } from '@/lib/server/oauth';
import { isProvider } from '@/lib/auth/providers';

// Passkeys and linked accounts of the signed-in person. The
// admin panel uses the same actions with `platform` (its own endpoints,
// confirmed with a TOTP code instead of the re-authentication step).

function refresh(platform: boolean) {
    if (platform) revalidatePath('/platform-admin', 'layout');
    else revalidatePath('/account/security');
}

const base = (platform: boolean) =>
    platform ? '/platform/me/passkeys' : '/me/passkeys';

export async function startPasskeyRegistrationAction(
    platform = false,
    code?: string,
): Promise<ActionResult<Schemas['PasskeyOptions']>> {
    return runAction(
        async () =>
            (
                await api<Schemas['PasskeyOptions']>(
                    `${base(platform)}/options`,
                    {
                        method: 'POST',
                        auth: platform ? 'platform' : 'session',
                        body: platform ? { code } : undefined,
                    },
                )
            ).data,
    );
}

export async function registerPasskeyAction(
    platform: boolean,
    ceremonyToken: string,
    name: string,
    credential: Record<string, unknown>,
): Promise<ActionResult<Schemas['Passkey']>> {
    const res = await runAction(
        async () =>
            (
                await api<Schemas['Passkey']>(base(platform), {
                    method: 'POST',
                    auth: platform ? 'platform' : 'session',
                    body: { ceremony_token: ceremonyToken, name, credential },
                })
            ).data,
    );
    refresh(platform);
    return res;
}

export async function renamePasskeyAction(
    platform: boolean,
    id: string,
    name: string,
): Promise<ActionResult> {
    const res = await runAction(() =>
        api(`${base(platform)}/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            auth: platform ? 'platform' : 'session',
            body: { name },
        }).then(() => undefined),
    );
    refresh(platform);
    return res;
}

export async function deletePasskeyAction(
    platform: boolean,
    id: string,
    code?: string,
): Promise<ActionResult> {
    const path = `${base(platform)}/${encodeURIComponent(id)}`;
    const res = await runAction(() =>
        (platform
            ? api(`${path}/delete`, {
                  method: 'POST',
                  auth: 'platform',
                  body: { code },
              })
            : api(path, { method: 'DELETE' })
        ).then(() => undefined),
    );
    refresh(platform);
    return res;
}

/** Forgets a recognised device: the next sign-in there asks for a code. */
export async function forgetRecognizedDeviceAction(
    id: string,
): Promise<ActionResult> {
    const res = await runAction(
        () =>
            api(`/me/recognized-devices/${encodeURIComponent(id)}`, {
                method: 'DELETE',
            }).then(() => undefined),
        (await getT())('account.recognized.forgotten'),
    );
    refresh(false);
    return res;
}

/** Begins linking GitHub, Google or Apple: the provider's address to open. */
export async function linkIdentityAction(
    provider: string,
): Promise<ActionResult<string>> {
    if (!isProvider(provider)) {
        return {
            ok: false,
            code: 'NOT_FOUND',
            message: (await getT())('errors.OAUTH_PROVIDER_DISABLED'),
        };
    }
    const browser = await startOAuthBrowser(provider);
    return runAction(
        async () =>
            (
                await api<Schemas['OAuthStart']>(`/me/identities/${provider}`, {
                    method: 'POST',
                    body: browser ? { browser } : undefined,
                })
            ).data.authorize_url,
    );
}

export async function unlinkIdentityAction(
    provider: string,
): Promise<ActionResult> {
    if (!isProvider(provider)) {
        return {
            ok: false,
            code: 'NOT_FOUND',
            message: (await getT())('errors.OAUTH_PROVIDER_DISABLED'),
        };
    }
    const res = await runAction(() =>
        api(`/me/identities/${provider}`, { method: 'DELETE' }).then(
            () => undefined,
        ),
    );
    revalidatePath('/account/security');
    return res;
}
