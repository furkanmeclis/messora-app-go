'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import { runAction } from '@/lib/server/actions';
import { papi } from '@/lib/server/platform';
import type { ActionResult, Schemas } from '@/lib/types';

const UUID = /^[0-9a-f-]{36}$/;

/*
 * The answer reviews (docs/ANSWER_REVIEWS.md): the switch for every company
 * and the permit of one in Europe. Every change needs a reason and is
 * recorded in the platform audit log.
 */

export async function setPlatformAnswerReviewsAction(
    enabled: boolean,
    reason: string,
): Promise<ActionResult<Schemas['PlatformAnswerReviews']>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            papi<Schemas['PlatformAnswerReviews']>('/platform/answer-reviews', {
                method: 'PUT',
                body: { enabled, reason },
            }).then((r) => r.data),
        t('answerReviews.admin.saved'),
    );
    revalidatePath('/platform-admin', 'layout');
    return res;
}

export async function permitAnswerReviewsAction(
    tenantId: string,
    permitted: boolean,
    reason: string,
): Promise<ActionResult<Schemas['PlatformTenantAnswerReviews']>> {
    if (!UUID.test(tenantId)) throw new Error('invalid id');
    const t = await getT();
    const res = await runAction(
        async () =>
            papi<Schemas['PlatformTenantAnswerReviews']>(
                `/platform/tenants/${tenantId}/answer-reviews`,
                { method: 'PUT', body: { permitted, reason } },
            ).then((r) => r.data),
        t('answerReviews.admin.saved'),
    );
    revalidatePath('/platform-admin', 'layout');
    return res;
}
