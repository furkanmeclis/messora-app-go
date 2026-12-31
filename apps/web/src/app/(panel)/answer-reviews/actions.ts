'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import type { AnswerReview, AnswerReviewState } from '@/lib/answer-reviews';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import type { ActionResult } from '@/lib/types';

const path = (id: string, what: string) =>
    `/answer-reviews/${encodeURIComponent(id)}/${what}`;

/** The member read these reviews of theirs; the page shows no message. */
export async function seenAnswerReviewsAction(ids: string[]): Promise<void> {
    await api('/answer-reviews/seen', { method: 'POST', body: { ids } }).catch(
        () => undefined, // they stay marked as new
    );
}

export async function moreAnswerReviewsAction(
    cursor: string,
): Promise<ActionResult<{ rows: AnswerReview[]; next?: string }>> {
    return runAction(async () => {
        const r = await api<AnswerReview[]>(
            `/answer-reviews?${new URLSearchParams({ cursor })}`,
        );
        return { rows: r.data, next: r.nextCursor };
    });
}

/** Everything kept in the member's reviews, for their file. */
export async function exportAnswerReviewsAction(): Promise<
    ActionResult<AnswerReview[]>
> {
    return runAction(async () =>
        api<AnswerReview[]>('/answer-reviews/export').then((r) => r.data),
    );
}

export async function objectAction(
    id: string,
    reason: string,
): Promise<ActionResult<AnswerReview>> {
    const t = await getT();
    return runAction(
        async () =>
            api<AnswerReview>(path(id, 'objection'), {
                method: 'POST',
                body: { reason },
            }).then((r) => r.data),
        t('answerReviews.objection.sent'),
    );
}

export async function decideAction(
    id: string,
    accept: boolean,
    note = '',
): Promise<ActionResult<undefined>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            api(path(id, 'decision'), {
                method: 'POST',
                body: { accept, note },
            }).then(() => undefined),
        t(
            accept
                ? 'answerReviews.objections.accepted'
                : 'answerReviews.objections.refused',
        ),
    );
    revalidatePath('/answer-reviews');
    return res;
}

/** told: somebody was just switched on for, so the team hears of it. */
export async function setAnswerReviewsAction(
    enabled: boolean,
    managers: boolean,
    told: boolean,
): Promise<ActionResult<AnswerReviewState>> {
    const t = await getT();
    const res = await runAction(
        async () =>
            api<AnswerReviewState>('/answer-reviews/settings', {
                method: 'PUT',
                body: { enabled, managers },
            }).then((r) => r.data),
        t(told ? 'answerReviews.settings.on' : 'answerReviews.settings.saved'),
    );
    revalidatePath('/', 'layout');
    return res;
}
