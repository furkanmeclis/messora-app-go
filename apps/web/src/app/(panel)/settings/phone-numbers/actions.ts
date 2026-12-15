'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/server/api';
import { field, runAction } from '@/lib/server/actions';
import type { ActionResult, SyncResult, WhatsAppAccount } from '@/lib/types';
import { getLocale, getT } from '@/i18n/server';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function check(id: string) {
    if (!UUID.test(id)) throw new Error('invalid id');
}

/** Connects an account; secrets go straight to the API and never back. */
export async function connectAccountAction(
    form: FormData,
): Promise<ActionResult<WhatsAppAccount>> {
    const appId = field(form, 'app_id');
    const appSecret = String(form.get('app_secret') ?? '').trim();
    const t = await getT();
    const locale = await getLocale();
    const res = await runAction(
        async () =>
            (
                await api<WhatsAppAccount>('/channels/accounts', {
                    method: 'POST',
                    locale,
                    idempotencyKey: field(form, 'idempotency_key') || undefined,
                    // Meta checks the token, then numbers and templates are
                    // imported: this can take a while.
                    timeoutMs: 60_000,
                    body: {
                        name: field(form, 'name'),
                        waba_id: field(form, 'waba_id'),
                        access_token: String(
                            form.get('access_token') ?? '',
                        ).trim(),
                        app_id: appId,
                        app_secret: appSecret,
                    },
                })
            ).data,
        t('channels.connect.done'),
    );
    revalidatePath('/settings/phone-numbers');
    return res;
}

export type AccountPatch = {
    name?: string;
    access_token?: string;
    app_secret?: string;
    app_id?: string;
    status?: 'active' | 'disabled';
};

export async function updateAccountAction(
    id: string,
    patch: AccountPatch,
): Promise<ActionResult> {
    check(id);
    const body: AccountPatch = {};
    if (patch.name !== undefined) body.name = patch.name.trim();
    if (patch.access_token) body.access_token = patch.access_token.trim();
    if (patch.app_secret) body.app_secret = patch.app_secret.trim();
    if (patch.app_id) body.app_id = patch.app_id.trim();
    if (patch.status) body.status = patch.status;
    const t = await getT();
    const message = body.status
        ? body.status === 'disabled'
            ? t('channels.edit.disabled')
            : t('channels.edit.enabled')
        : body.access_token || body.app_secret
          ? t('channels.edit.credentialsUpdated')
          : t('channels.edit.updated');
    const locale = await getLocale();
    const res = await runAction(
        () =>
            api(`/channels/accounts/${id}`, {
                method: 'PATCH',
                body,
                locale,
                timeoutMs: 30_000,
            }).then(() => undefined),
        message,
    );
    revalidatePath('/settings/phone-numbers');
    return res;
}

/** Asks Meta about the stored token now (validity, permissions, expiry). */
export async function checkAccountAction(
    id: string,
): Promise<ActionResult<WhatsAppAccount>> {
    check(id);
    const res = await runAction(
        async () =>
            (
                await api<WhatsAppAccount>(`/channels/accounts/${id}/check`, {
                    method: 'POST',
                    timeoutMs: 60_000,
                })
            ).data,
    );
    revalidatePath('/settings/phone-numbers');
    return res;
}

export async function syncAccountAction(
    id: string,
): Promise<ActionResult<SyncResult>> {
    check(id);
    const res = await runAction(async () => {
        const r = await api<SyncResult>(`/channels/accounts/${id}/sync`, {
            method: 'POST',
            timeoutMs: 60_000,
        });
        return r.data;
    });
    revalidatePath('/settings/phone-numbers');
    revalidatePath('/templates');
    return res;
}

export async function disconnectAccountAction(
    id: string,
): Promise<ActionResult> {
    check(id);
    const t = await getT();
    const res = await runAction(
        () =>
            api(`/channels/accounts/${id}`, { method: 'DELETE' }).then(
                () => undefined,
            ),
        t('channels.disconnect.done'),
    );
    revalidatePath('/settings/phone-numbers');
    return res;
}

/**
 * Switches a number's notification mode (Partner API): no inbox, AI,
 * automations or auto-replies on it.
 */
export async function setNotificationModeAction(
    id: string,
    enabled: boolean,
): Promise<ActionResult> {
    check(id);
    const t = await getT();
    const res = await runAction(
        () =>
            api(`/partner/numbers/${id}/notification-mode`, {
                method: 'PUT',
                body: { enabled },
            }).then(() => undefined),
        enabled
            ? t('channels.numbers.notificationOn')
            : t('channels.numbers.notificationOff'),
    );
    revalidatePath('/settings/phone-numbers');
    revalidatePath('/inbox');
    return res;
}

export async function setDefaultNumberAction(
    id: string,
): Promise<ActionResult> {
    check(id);
    const t = await getT();
    const res = await runAction(
        () =>
            api(`/channels/phone-numbers/${id}/default`, {
                method: 'POST',
            }).then(() => undefined),
        t('channels.numbers.defaultChanged'),
    );
    revalidatePath('/settings/phone-numbers');
    return res;
}
