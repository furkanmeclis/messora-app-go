'use server';

import { revalidatePath } from 'next/cache';
import { runAction } from '@/lib/server/actions';
import { papi } from '@/lib/server/platform';
import { getT } from '@/i18n/server';
import type { ActionResult, Schemas } from '@/lib/types';

/* The support inbox, the feedback board and the support settings of the
 * platform admin panel. */

type Detail = Schemas['PlatformSupportTicketDetail'];
type Method = 'POST' | 'PUT' | 'PATCH' | 'DELETE';

async function call<T>(
    path: string,
    method: Method,
    body: unknown,
    ok?: Parameters<Awaited<ReturnType<typeof getT>>>[0],
): Promise<ActionResult<T>> {
    const t = await getT();
    const r = await runAction(
        async () => (await papi<T>(path, { method, body })).data,
        ok ? t(ok) : undefined,
    );
    revalidatePath('/platform-admin', 'layout');
    return r;
}

export async function updateTicketAction(
    id: string,
    body: Schemas['PlatformSupportTicketPatch'],
): Promise<ActionResult<Detail>> {
    return call(
        `/platform/support/tickets/${id}`,
        'PATCH',
        body,
        'support.admin.ticket.saved',
    );
}

export async function replyAdminTicketAction(
    id: string,
    body: Schemas['PlatformSupportReplyRequest'],
): Promise<ActionResult<Detail>> {
    return call(
        `/platform/support/tickets/${id}/messages`,
        'POST',
        body,
        body.internal
            ? 'support.admin.ticket.noteSaved'
            : 'support.admin.ticket.sent',
    );
}

export async function mergeTicketAction(
    id: string,
    into: string,
): Promise<ActionResult<Detail>> {
    return call(
        `/platform/support/tickets/${id}/merge`,
        'POST',
        { into_ticket_id: into },
        'support.admin.ticket.merged',
    );
}

export async function ticketSupportAccessAction(
    id: string,
    body: Schemas['PlatformSupportAccessRequest'],
): Promise<ActionResult<Schemas['SupportSessionStarted']>> {
    return call(`/platform/support/tickets/${id}/support-access`, 'POST', body);
}

export async function saveSupportSettingsAction(
    body: Schemas['SupportSettings'],
): Promise<ActionResult<Schemas['SupportSettings']>> {
    return call(
        '/platform/support/settings',
        'PUT',
        body,
        'support.admin.settings.saved',
    );
}

/* Inbound e-mail and the signature. */

export async function saveInboundSecretsAction(
    body: Schemas['SupportInboundSecrets'],
): Promise<ActionResult<Schemas['SupportInboundStatus']>> {
    return call(
        '/platform/support/inbound',
        'PUT',
        body,
        'support.admin.inbound.saved',
    );
}

export async function previewSignatureAction(
    body: Schemas['SupportSignaturePreviewRequest'],
): Promise<ActionResult<Schemas['SupportSignaturePreviewResponse']['data']>> {
    return call('/platform/support/signature-preview', 'POST', body);
}

export async function createCannedAction(
    body: Schemas['CannedResponseInput'],
): Promise<ActionResult<Schemas['CannedResponse']>> {
    return call(
        '/platform/support/canned-responses',
        'POST',
        body,
        'support.admin.settings.canned.saved',
    );
}

export async function updateCannedAction(
    id: string,
    body: Schemas['CannedResponsePatch'],
): Promise<ActionResult<Schemas['CannedResponse']>> {
    return call(
        `/platform/support/canned-responses/${id}`,
        'PATCH',
        body,
        'support.admin.settings.canned.saved',
    );
}

export async function deleteCannedAction(
    id: string,
): Promise<ActionResult<undefined>> {
    return call(
        `/platform/support/canned-responses/${id}`,
        'DELETE',
        undefined,
        'support.admin.settings.canned.deleted',
    );
}

export async function updateFeedbackAction(
    id: string,
    body: Schemas['PlatformFeedbackPatch'],
): Promise<ActionResult<Schemas['PlatformFeedbackItem']>> {
    return call(
        `/platform/support/feedback/${id}`,
        'PATCH',
        body,
        'support.admin.feedback.saved',
    );
}

export async function convertFeedbackAction(
    id: string,
    body: Schemas['PlatformFeedbackConvertRequest'],
): Promise<ActionResult<Detail>> {
    return call(
        `/platform/support/feedback/${id}/ticket`,
        'POST',
        body,
        'support.admin.feedback.converted',
    );
}

/* The feedback engine (docs/SUPPORT.md "Feedback engine"). */

export async function updateFeedbackResponseAction(
    id: string,
    body: Schemas['PlatformFeedbackPatch'],
): Promise<ActionResult<Schemas['PlatformFeedbackResponse']>> {
    return call(
        `/platform/feedback/responses/${id}`,
        'PATCH',
        body,
        'support.admin.feedback.saved',
    );
}

export async function markPublicationAction(
    id: string,
    state: 'published' | 'removed',
): Promise<ActionResult<unknown>> {
    return call(
        `/platform/feedback/publications/${id}`,
        'PATCH',
        { state },
        'feedback.admin.publications.marked',
    );
}

export async function saveFeedbackSettingsAction(
    body: Schemas['PlatformFeedbackSettings'],
): Promise<ActionResult<Schemas['PlatformFeedbackSettings']>> {
    return call(
        '/platform/feedback/settings',
        'PUT',
        body,
        'feedback.admin.settings.saved',
    );
}

export async function saveQuestionSetAction(
    key: Schemas['FeedbackQuestionSetKey'],
    body: Schemas['PlatformFeedbackQuestionSetInput'],
): Promise<ActionResult<Schemas['PlatformFeedbackQuestionSet']>> {
    return call(
        `/platform/feedback/question-sets/${key}`,
        'PUT',
        body,
        'feedback.admin.settings.textsSaved',
    );
}
