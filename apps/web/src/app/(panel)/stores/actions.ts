'use server';

import { getT } from '@/i18n/server';
import { runAction } from '@/lib/server/actions';
import { api } from '@/lib/server/api';
import type { ActionResult, Schemas } from '@/lib/types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function check(id: string) {
    if (!UUID.test(id)) throw new Error('invalid id');
}

/** Reads a store's state again (the page follows an import with it). */
export async function getStoreAction(
    id: string,
): Promise<ActionResult<Schemas['Store']>> {
    check(id);
    return runAction(
        async () => (await api<Schemas['Store']>(`/stores/${id}`)).data,
    );
}

/** Has the whole store read again. */
export async function syncStoreAction(
    id: string,
): Promise<ActionResult<Schemas['Store']>> {
    check(id);
    const t = await getT();
    return runAction(
        async () =>
            (
                await api<Schemas['Store']>(`/stores/${id}/sync`, {
                    method: 'POST',
                })
            ).data,
        t('stores.requested'),
    );
}
