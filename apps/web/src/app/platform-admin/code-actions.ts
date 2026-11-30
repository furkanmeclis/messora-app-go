'use server';

import { revalidatePath } from 'next/cache';
import { runAction } from '@/lib/server/actions';
import { papi } from '@/lib/server/platform';
import { getT } from '@/i18n/server';
import type { ActionResult, Schemas } from '@/lib/types';

/*
 * Discount and bonus codes in the platform admin panel: codes, batches
 * and releasing a redemption.
 */

type Key = Parameters<Awaited<ReturnType<typeof getT>>>[0];

async function call<T>(
    path: string,
    method: 'POST' | 'PUT',
    body: unknown,
    okKey?: Key,
    vars?: Record<string, string>,
): Promise<ActionResult<T>> {
    const t = await getT();
    const r = await runAction(
        async () => (await papi<T>(path, { method, body })).data,
        okKey ? t(okKey, vars) : undefined,
    );
    revalidatePath('/platform-admin/codes');
    return r;
}

export async function createCodeAction(
    body: Schemas['PromoCodeInput'],
): Promise<ActionResult<Schemas['PromoCode']>> {
    return call('/platform/billing/codes', 'POST', body, 'codes.admin.created');
}

export async function updateCodeAction(
    id: string,
    body: Schemas['PromoCodeUpdate'],
): Promise<ActionResult<Schemas['PromoCode']>> {
    return call(
        `/platform/billing/codes/${encodeURIComponent(id)}`,
        'PUT',
        body,
        'codes.admin.saved',
    );
}

export async function createBatchAction(
    body: Schemas['PromoBatchInput'],
): Promise<ActionResult<Schemas['PromoBatch']>> {
    return call(
        '/platform/billing/code-batches',
        'POST',
        body,
        'codes.admin.batchCreated',
        { n: String(body.count) },
    );
}

export async function setBatchActiveAction(
    id: string,
    active: boolean,
): Promise<ActionResult<Schemas['PromoBatch']>> {
    return call(
        `/platform/billing/code-batches/${encodeURIComponent(id)}`,
        'PUT',
        { active },
        'codes.admin.batchSaved',
    );
}

export async function releaseRedemptionAction(
    id: string,
    reason: string,
): Promise<ActionResult<Schemas['PromoRedemption']>> {
    return call(
        `/platform/billing/code-redemptions/${encodeURIComponent(id)}/release`,
        'POST',
        { reason },
        'codes.admin.released',
    );
}
