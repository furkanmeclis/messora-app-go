'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import { runAction } from '@/lib/server/actions';
import { papi } from '@/lib/server/platform';
import type { ActionResult, Schemas } from '@/lib/types';

/* Company data requests in the platform admin panel: approval, rejection
 * and the settings. */

type DataRequest = Schemas['DataRequest'];

async function call<T>(
    path: string,
    method: 'POST' | 'PUT',
    body: unknown,
    ok: Parameters<Awaited<ReturnType<typeof getT>>>[0],
): Promise<ActionResult<T>> {
    const t = await getT();
    const r = await runAction(
        async () => (await papi<T>(path, { method, body })).data,
        t(ok),
    );
    revalidatePath('/platform-admin', 'layout');
    return r;
}

export async function approveDataRequestAction(
    id: string,
    note: string,
): Promise<ActionResult<DataRequest>> {
    return call(
        `/platform/data-requests/${encodeURIComponent(id)}/approve`,
        'POST',
        note.trim() ? { note: note.trim() } : {},
        'privacy.admin.approve.done',
    );
}

export async function rejectDataRequestAction(
    id: string,
    reason: string,
): Promise<ActionResult<DataRequest>> {
    return call(
        `/platform/data-requests/${encodeURIComponent(id)}/reject`,
        'POST',
        { reason: reason.trim() },
        'privacy.admin.reject.done',
    );
}

export async function saveDataRequestSettingsAction(
    body: Schemas['DataRequestSettings'],
): Promise<ActionResult<Schemas['DataRequestSettings']>> {
    return call(
        '/platform/data-request-settings',
        'PUT',
        body,
        'privacy.admin.settings.saved',
    );
}
