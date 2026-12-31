'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import { runAction } from '@/lib/server/actions';
import { api } from '@/lib/server/api';
import type { ActionResult, Schemas } from '@/lib/types';

type State = Schemas['FeedbackState'];

/** Whether the person is asked, and what about; null when it cannot tell. */
export async function feedbackStateAction(): Promise<State | null> {
    try {
        return (await api<State>('/feedback')).data;
    } catch {
        return null;
    }
}

/** Takes the invitation that is due; null when another device has it. */
export async function claimInvitationAction(): Promise<
    Schemas['FeedbackForm'] | null
> {
    try {
        return (
            await api<Schemas['FeedbackInvitation']>('/feedback/invitation', {
                method: 'POST',
            })
        ).data.form;
    } catch {
        return null;
    }
}

export async function laterAction(): Promise<ActionResult<State>> {
    return runAction(
        async () =>
            (await api<State>('/feedback/invitation/later', { method: 'POST' }))
                .data,
    );
}

export async function feedbackFormAction(
    kind: 'module' | 'general' | 'listing',
    module?: string,
): Promise<ActionResult<Schemas['FeedbackForm']>> {
    const q = new URLSearchParams({ kind, ...(module && { module }) });
    return runAction(
        async () =>
            (await api<Schemas['FeedbackForm']>(`/feedback/form?${q}`)).data,
    );
}

export async function sendAnswersAction(
    body: Schemas['FeedbackResponseRequest'],
): Promise<ActionResult<State>> {
    return runAction(
        async () =>
            (
                await api<State>('/feedback/responses', {
                    method: 'POST',
                    body,
                })
            ).data,
    );
}

export async function allowListingAction(
    body: Schemas['FeedbackListingRequest'],
): Promise<ActionResult<Schemas['FeedbackPermission']>> {
    return runAction(
        async () =>
            (
                await api<Schemas['FeedbackPermission']>('/feedback/listing', {
                    method: 'POST',
                    body,
                })
            ).data,
    );
}

export async function setFrequencyAction(
    body: Schemas['FeedbackFrequencyRequest'],
): Promise<ActionResult<State>> {
    const t = await getT();
    return runAction(
        async () =>
            (await api<State>('/feedback/frequency', { method: 'PUT', body }))
                .data,
        body.frequency === 'never'
            ? t('feedback.frequency.neverSaved')
            : t('feedback.frequency.saved'),
    );
}

export async function withdrawPermissionAction(
    id: string,
): Promise<ActionResult<Schemas['FeedbackPermission']>> {
    const t = await getT();
    const r = await runAction(
        async () =>
            (
                await api<Schemas['FeedbackPermission']>(
                    `/feedback/permissions/${id}/withdraw`,
                    { method: 'POST' },
                )
            ).data,
        t('feedback.settings.withdrawnToast'),
    );
    revalidatePath('/account/notifications');
    return r;
}
