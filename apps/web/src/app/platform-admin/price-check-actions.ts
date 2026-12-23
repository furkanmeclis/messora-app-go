'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import { runAction } from '@/lib/server/actions';
import { papi } from '@/lib/server/platform';
import type { ActionResult, Schemas } from '@/lib/types';

type Checks = Schemas['PriceChecks'];

/** Reads the official price pages now; no price changes. */
export async function runPriceChecksAction(
    sources: Schemas['PriceCheckSource'][],
): Promise<ActionResult<Checks>> {
    return runAction(
        async () =>
            (
                await papi<Checks>('/platform/price-checks/run', {
                    method: 'POST',
                    body: { sources },
                })
            ).data,
    );
}

/** Applies AI prices the check found. */
export async function applyPriceChangesAction(
    changes: Schemas['PriceChangeChoice'][],
): Promise<ActionResult<Checks>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<Checks>('/platform/price-checks/apply', {
                    method: 'POST',
                    body: { changes },
                })
            ).data,
        t('priceCheck.applied', { count: changes.length }),
    );
    revalidatePath('/platform-admin', 'layout');
    return r;
}
