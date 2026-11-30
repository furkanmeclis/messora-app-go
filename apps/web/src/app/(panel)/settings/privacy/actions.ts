'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import type { ActionResult, Schemas } from '@/lib/types';

type DataRequest = Schemas['DataRequest'];

const PAGE = '/settings/privacy';

/** Opens an export, anonymization or deletion request. */
export async function createDataRequestAction(
    body: Schemas['CreateDataRequest'],
): Promise<ActionResult<DataRequest>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<DataRequest>('/privacy/data-requests', {
                    method: 'POST',
                    body,
                })
            ).data,
        t('privacy.new.sent'),
    );
    revalidatePath(PAGE);
    return r;
}

/** Cancels a request that waits for approval or is in its cooling-off period. */
export async function cancelDataRequestAction(
    id: string,
): Promise<ActionResult<DataRequest>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<DataRequest>(
                    `/privacy/data-requests/${encodeURIComponent(id)}/cancel`,
                    { method: 'POST' },
                )
            ).data,
        t('privacy.cancel.done'),
    );
    revalidatePath(PAGE);
    return r;
}

/**
 * The ZIP password of a ready export, after the account password is
 * checked again. The value goes straight back to the dialog; it is never
 * stored.
 */
export async function revealDataRequestPasswordAction(
    id: string,
    password: string,
): Promise<ActionResult<string>> {
    const r = await runAction(
        async () =>
            (
                await api<{ password: string }>(
                    `/privacy/data-requests/${encodeURIComponent(id)}/password`,
                    { method: 'POST', body: { password } },
                )
            ).data.password,
    );
    revalidatePath(PAGE);
    return r;
}
