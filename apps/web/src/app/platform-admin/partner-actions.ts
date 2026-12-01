'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import { runAction } from '@/lib/server/actions';
import { papi } from '@/lib/server/platform';
import type { ActionResult, Schemas } from '@/lib/types';

/* Provider programme applications in the platform admin panel: approval
 * (the provider's workspace and plan) and rejection. */

export async function approvePartnerApplicationAction(
    id: string,
    body: Schemas['PartnerApplicationApproval'],
): Promise<ActionResult<Schemas['PartnerApplicationApproved']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<Schemas['PartnerApplicationApproved']>(
                    `/platform/partner-applications/${encodeURIComponent(id)}/approve`,
                    { method: 'POST', body },
                )
            ).data,
        t('partners.admin.approve.done'),
    );
    revalidatePath('/platform-admin', 'layout');
    return r;
}

export async function rejectPartnerApplicationAction(
    id: string,
    reason: string,
): Promise<ActionResult<Schemas['PartnerApplication']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await papi<Schemas['PartnerApplication']>(
                    `/platform/partner-applications/${encodeURIComponent(id)}/reject`,
                    { method: 'POST', body: { reason: reason.trim() } },
                )
            ).data,
        t('partners.admin.reject.done'),
    );
    revalidatePath('/platform-admin', 'layout');
    return r;
}
