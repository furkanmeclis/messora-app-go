'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import type { ActionResult, Schemas } from '@/lib/types';
import { getT } from '@/i18n/server';

/* Support tickets and feedback of the workspace (Phase 18 P8). */

type Detail = Schemas['SupportTicketDetail'];

function refresh(id?: string) {
    revalidatePath('/support');
    if (id) revalidatePath(`/support/${id}`);
}

export async function createTicketAction(
    body: Schemas['CreateSupportTicketRequest'],
): Promise<ActionResult<Detail>> {
    const r = await runAction(
        async () =>
            (
                await api<Detail>('/support/tickets', {
                    method: 'POST',
                    body,
                })
            ).data,
    );
    if (r.ok) {
        const t = await getT();
        r.message = t('support.form.created', { number: r.data.number });
    }
    refresh();
    return r;
}

export async function replyTicketAction(
    id: string,
    body: Schemas['SupportReplyRequest'],
): Promise<ActionResult<Detail>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Detail>(`/support/tickets/${id}/messages`, {
                    method: 'POST',
                    body,
                })
            ).data,
        t('support.thread.sent'),
    );
    refresh(id);
    return r;
}

export async function setTicketStatusAction(
    id: string,
    op: 'close' | 'reopen',
): Promise<ActionResult<Detail>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Detail>(`/support/tickets/${id}/${op}`, {
                    method: 'POST',
                })
            ).data,
        t(
            op === 'close'
                ? 'support.actions.closed'
                : 'support.actions.reopened',
        ),
    );
    refresh(id);
    return r;
}

export async function rateTicketAction(
    id: string,
    body: Schemas['SupportRatingRequest'],
): Promise<ActionResult<Detail>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Detail>(`/support/tickets/${id}/rating`, {
                    method: 'PUT',
                    body,
                })
            ).data,
        t('support.rating.thanks'),
    );
    refresh(id);
    return r;
}

export async function sendFeedbackAction(
    body: Schemas['CreateFeedbackRequest'],
): Promise<ActionResult<Schemas['FeedbackItem']>> {
    const t = await getT();
    return runAction(
        async () =>
            (
                await api<Schemas['FeedbackItem']>('/support/feedback', {
                    method: 'POST',
                    body,
                })
            ).data,
        t('support.feedback.sent'),
    );
}

/** The form's options (for the feedback dialog, loaded when it opens). */
export async function supportOptionsAction(): Promise<
    ActionResult<Schemas['SupportOptions']>
> {
    return runAction(
        async () =>
            (await api<Schemas['SupportOptions']>('/support/options')).data,
    );
}

/** Unread support replies for the help menu's badge. */
export async function supportSummaryAction(): Promise<
    Schemas['SupportSummary'] | null
> {
    try {
        return (await api<Schemas['SupportSummary']>('/support/summary')).data;
    } catch {
        return null;
    }
}
