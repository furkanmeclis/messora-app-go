'use server';

import { revalidatePath } from 'next/cache';
import { runAction } from '@/lib/server/actions';
import { papi } from '@/lib/server/platform';
import type { ActionResult, Schemas } from '@/lib/types';

/* The permanent purge of a company or an account: the worker counts or
 * deletes, the panel asks for the run until it is over. */

type Run = Schemas['PlatformPurgeRun'];

export async function startPurgeAction(
    body: Schemas['CreatePlatformPurgeRequest'],
): Promise<ActionResult<Run>> {
    return runAction(
        async () =>
            (await papi<Run>('/platform/purges', { method: 'POST', body }))
                .data,
    );
}

export async function purgeRunAction(id: string): Promise<ActionResult<Run>> {
    const r = await runAction(
        async () =>
            (await papi<Run>(`/platform/purges/${encodeURIComponent(id)}`))
                .data,
    );
    if (r.ok && r.data.execute && r.data.status === 'completed')
        revalidatePath('/platform-admin', 'layout');
    return r;
}
