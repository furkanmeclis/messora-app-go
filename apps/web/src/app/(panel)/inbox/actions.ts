'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import { getT } from '@/i18n/server';
import { replyTarget, validWamid } from '@/lib/quote';
import type {
    ActionResult,
    AIDraft,
    CampaignParams,
    Conversation,
    ConversationActivity,
    ConversationAIMode,
    ConversationNote,
    InboxMessage,
    Note,
    Tag,
    Schemas,
} from '@/lib/types';

// Actions on one conversation do not render the page again: the inbox reads
// what they changed (InboxStore.changed).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function check(id: string) {
    if (!UUID.test(id)) throw new Error('invalid id');
}

export type Reply =
    | { type: 'text'; body: string }
    | {
          type: 'template';
          name: string;
          language: string;
          params?: CampaignParams;
      }
    | {
          type: 'image' | 'video' | 'audio' | 'document';
          /** A Meta media id (uploaded now) … */
          id?: string;
          /** … or a media library file. */
          asset_id?: string;
          filename?: string;
          caption?: string;
      };

const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Sends a message in a conversation (the API applies the 24h rules).
 * replyTo, the WhatsApp id of a message of the conversation, sends it as a
 * quoted reply to that message; templates cannot quote and ignore it.
 * seen, the newest message the member saw: nothing is sent when somebody
 * else wrote to the customer after it (CONVERSATION_ADVANCED).
 */
export async function replyAction(
    conversationId: string,
    reply: Reply,
    idempotencyKey: string,
    replyTo?: string,
    seen?: string,
): Promise<ActionResult> {
    check(conversationId);
    if (seen !== undefined) check(seen);
    if (replyTo !== undefined && !validWamid(replyTo))
        throw new Error('invalid reply target');
    const content =
        reply.type === 'text'
            ? { type: 'text', text: { body: reply.body } }
            : reply.type === 'template'
              ? {
                    type: 'template',
                    template: {
                        name: reply.name,
                        language: reply.language,
                        ...(reply.params ? { params: reply.params } : {}),
                    },
                }
              : {
                    type: reply.type,
                    media: {
                        ...(reply.asset_id && UUID_RE.test(reply.asset_id)
                            ? { asset_id: reply.asset_id }
                            : { id: reply.id }),
                        ...(reply.type === 'document' && reply.filename
                            ? { filename: reply.filename }
                            : {}),
                        ...(reply.caption && reply.type !== 'audio'
                            ? { caption: reply.caption }
                            : {}),
                    },
                };
    const body = {
        ...content,
        ...replyTarget(reply.type, replyTo ? { wamid: replyTo } : null),
        ...(seen ? { if_last_message_id: seen } : {}),
    };
    const res = await runAction(() =>
        api(`/conversations/${conversationId}/messages`, {
            method: 'POST',
            body,
            idempotencyKey,
        }).then(() => undefined),
    );
    return res;
}

/**
 * Reacts to a message of the conversation with emoji; '' removes our
 * reaction. One reaction per message: a new emoji replaces the old one.
 */
export async function reactAction(
    conversationId: string,
    messageId: string,
    emoji: string,
    idempotencyKey: string,
): Promise<ActionResult> {
    check(conversationId);
    check(messageId);
    if (emoji.length > 16) throw new Error('invalid emoji');
    const res = await runAction(() =>
        api(`/conversations/${conversationId}/messages`, {
            method: 'POST',
            body: {
                type: 'reaction',
                reaction: { message_id: messageId, emoji },
            },
            idempotencyKey,
        }).then(() => undefined),
    );
    return res;
}

export async function assignAction(
    conversationId: string,
    assigneeId: string | null,
    /** The colleague's name, for the confirmation. */
    name?: string,
): Promise<ActionResult> {
    check(conversationId);
    if (assigneeId) check(assigneeId);
    const res = await runAction(
        () =>
            api<Conversation>(`/conversations/${conversationId}/assignment`, {
                method: 'PUT',
                body: { assignee_id: assigneeId },
            }).then(() => undefined),
        (await getT())(
            assigneeId && name
                ? 'inbox.toast.handedOver'
                : assigneeId
                  ? 'inbox.toast.assigned'
                  : 'inbox.toast.unassigned',
            { name: String(name ?? '').slice(0, 100) },
        ),
    );
    return res;
}

/** The customer's last message needs no answer, or does after all. */
export async function noReplyAction(
    conversationId: string,
    needed: boolean,
): Promise<ActionResult> {
    check(conversationId);
    const res = await runAction(
        () =>
            api<Conversation>(
                `/conversations/${conversationId}/no-reply-needed`,
                { method: 'PUT', body: { no_reply_needed: !needed } },
            ).then(() => undefined),
        (await getT())(needed ? 'inbox.noReply.undone' : 'inbox.noReply.done'),
    );
    return res;
}

/** Whether a customer message is an automatic greeting or away message. */
export async function setAutoReplyAction(
    conversationId: string,
    messageId: string,
    automatic: boolean,
): Promise<ActionResult> {
    check(conversationId);
    check(messageId);
    const res = await runAction(
        () =>
            api(
                `/conversations/${conversationId}/messages/${messageId}/auto-reply`,
                { method: 'PUT', body: { automatic } },
            ).then(() => undefined),
        (await getT())(
            automatic
                ? 'autoReplies.chat.markedAutomatic'
                : 'autoReplies.chat.markedReal',
        ),
    );
    return res;
}

/** Who has how much open; also former members who still have something. */
export async function teamWorkloadAction(): Promise<
    ActionResult<Schemas['ConversationAssignee'][]>
> {
    return runAction(
        async () =>
            (
                await api<Schemas['ConversationAssignee'][]>(
                    '/conversations/assignees?include_inactive=true',
                )
            ).data,
    );
}

/** Moves every open conversation of a member. */
export async function handOverAllAction(
    input: Schemas['HandOverConversationsRequest'],
): Promise<ActionResult<number>> {
    check(input.from_user_id);
    if (input.assignee_id) check(input.assignee_id);
    if (input.department_id) check(input.department_id);
    const res = await runAction(
        async () =>
            (
                await api<{ moved: number }>('/conversations/handover', {
                    method: 'POST',
                    body: input,
                })
            ).data.moved,
    );
    revalidatePath('/inbox');
    return res;
}

export async function setStatusAction(
    conversationId: string,
    status: 'close' | 'reopen',
): Promise<ActionResult> {
    check(conversationId);
    const res = await runAction(
        () =>
            api<Conversation>(`/conversations/${conversationId}/${status}`, {
                method: 'POST',
            }).then(() => undefined),
        (await getT())(
            status === 'close' ? 'inbox.toast.closed' : 'inbox.toast.reopened',
        ),
    );
    return res;
}

/**
 * Tells the customer an agent is typing. Fire-and-forget: the server paces
 * and filters, and nothing about a failure is shown.
 */
export async function typingAction(conversationId: string): Promise<void> {
    check(conversationId);
    try {
        await api(`/conversations/${conversationId}/typing`, {
            method: 'POST',
        });
    } catch {
        // Not worth interrupting the agent.
    }
}

/** Older messages of a thread, for "Load older". */
export async function olderMessagesAction(
    conversationId: string,
    cursor: string,
): Promise<ActionResult<{ items: InboxMessage[]; next?: string }>> {
    check(conversationId);
    check(cursor);
    return runAction(async () => {
        const r = await api<InboxMessage[]>(
            `/conversations/${conversationId}/messages?limit=50&cursor=${cursor}`,
        );
        return { items: r.data, next: r.nextCursor };
    });
}

export async function addNoteAction(
    contactId: string,
    body: string,
    idempotencyKey: string,
): Promise<ActionResult<Note>> {
    check(contactId);
    const res = await runAction(
        async () =>
            (
                await api<Note>(`/contacts/${contactId}/notes`, {
                    method: 'POST',
                    body: { body },
                    idempotencyKey,
                })
            ).data,
        (await getT())('inbox.toast.noteAdded'),
    );
    return res;
}

/** Every tag, for the side panel's suggestions (read when it is edited). */
export async function tagsAction(): Promise<ActionResult<Tag[]>> {
    return runAction(async () => (await api<Tag[]>('/tags')).data);
}

/** Replaces the customer's tags; new names become new tags. */
export async function contactTagsAction(
    contactId: string,
    tags: string[],
): Promise<ActionResult> {
    check(contactId);
    const res = await runAction(
        () =>
            api(`/contacts/${contactId}`, {
                method: 'PATCH',
                body: { tags },
            }).then(() => undefined),
        (await getT())('inbox.toast.tagsSaved'),
    );
    if (res.ok) {
        revalidatePath('/inbox');
        revalidatePath('/contacts');
    }
    return res;
}

// ── AI handoff ─────────────────────────────────────────────────────────────

export async function setAIModeAction(
    conversationId: string,
    mode: ConversationAIMode,
): Promise<ActionResult> {
    check(conversationId);
    const res = await runAction(
        () =>
            api<Conversation>(`/conversations/${conversationId}/ai-mode`, {
                method: 'PUT',
                body: { mode },
            }).then(() => undefined),
        (await getT())('inbox.ai.toast.modeSet'),
    );
    return res;
}

/** Pauses the automatic replies of Messora and ClickFix in a conversation, or
 * lets them go on. */
export async function automaticRepliesAction(
    conversationId: string,
    paused: boolean,
): Promise<ActionResult> {
    check(conversationId);
    return runAction(
        () =>
            api<Conversation>(
                `/conversations/${conversationId}/automatic-replies`,
                { method: 'PUT', body: { paused } },
            ).then(() => undefined),
        (await getT())(
            paused ? 'clickfix.thread.paused' : 'clickfix.thread.resumed',
        ),
    );
}

export async function handOffAction(
    conversationId: string,
    to: 'ai' | 'human',
    assigneeId: string | null = null,
): Promise<ActionResult> {
    check(conversationId);
    if (assigneeId) check(assigneeId);
    const res = await runAction(
        () =>
            api<Conversation>(`/conversations/${conversationId}/handoff`, {
                method: 'POST',
                body:
                    to === 'ai'
                        ? { to, mode: 'auto_reply' }
                        : { to, assignee_id: assigneeId },
            }).then(() => undefined),
        (await getT())(
            to === 'ai' ? 'inbox.ai.toast.toAI' : 'inbox.ai.toast.toHuman',
        ),
    );
    return res;
}

export async function takeOverAction(
    conversationId: string,
): Promise<ActionResult> {
    check(conversationId);
    const res = await runAction(
        () =>
            api<Conversation>(`/conversations/${conversationId}/takeover`, {
                method: 'POST',
            }).then(() => undefined),
        (await getT())('inbox.ai.toast.takenOver'),
    );
    return res;
}

export async function addConversationNoteAction(
    conversationId: string,
    body: string,
    forAI: boolean,
    idempotencyKey: string,
): Promise<ActionResult> {
    check(conversationId);
    const res = await runAction(
        () =>
            api<ConversationNote>(`/conversations/${conversationId}/notes`, {
                method: 'POST',
                body: { body, for_ai: forAI },
                idempotencyKey,
            }).then(() => undefined),
        (await getT())('inbox.toast.noteAdded'),
    );
    return res;
}

export async function decideDraftAction(
    conversationId: string,
    draftId: string,
    decision: 'accept' | 'reject',
    body?: string,
): Promise<ActionResult> {
    check(conversationId);
    check(draftId);
    const res = await runAction(
        () =>
            api<AIDraft>(
                `/conversations/${conversationId}/ai-drafts/${draftId}/${decision}`,
                {
                    method: 'POST',
                    ...(decision === 'accept' && body
                        ? { body: { body } }
                        : {}),
                },
            ).then(() => undefined),
        (await getT())(
            decision === 'accept'
                ? 'inbox.ai.toast.draftSent'
                : 'inbox.ai.toast.draftRejected',
        ),
    );
    return res;
}

export async function setContactAIAction(
    contactId: string,
    disabled: boolean,
): Promise<ActionResult> {
    check(contactId);
    const res = await runAction(
        () =>
            api(`/contacts/${contactId}/ai`, {
                method: 'PUT',
                body: { disabled },
            }).then(() => undefined),
        (await getT())(
            disabled ? 'inbox.ai.toast.contactOff' : 'inbox.ai.toast.contactOn',
        ),
    );
    revalidatePath('/inbox');
    return res;
}

/** Older activity of a conversation, for "Older". */
export async function olderActivityAction(
    conversationId: string,
    cursor: string,
): Promise<ActionResult<{ items: ConversationActivity[]; next?: string }>> {
    check(conversationId);
    check(cursor);
    return runAction(async () => {
        const r = await api<ConversationActivity[]>(
            `/conversations/${conversationId}/activity?limit=50&cursor=${cursor}`,
        );
        return { items: r.data, next: r.nextCursor };
    });
}
