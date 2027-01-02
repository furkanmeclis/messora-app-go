'use server';

import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import type { ActionResult, Schemas } from '@/lib/types';

type Thread = Schemas['AssistantThread'];

/** The assistant's state for the member (availability, model, tools). */
export async function assistantInfoAction(): Promise<
    ActionResult<Schemas['AssistantInfo']>
> {
    return runAction(() =>
        api<Schemas['AssistantInfo']>('/assistant/info').then((r) => r.data),
    );
}

/** The member's chats, most recently used first. */
export async function listAssistantThreadsAction(): Promise<
    ActionResult<Thread[]>
> {
    return runAction(() =>
        api<Thread[]>('/assistant/threads?limit=100').then((r) => r.data),
    );
}

/** A chat with its messages. */
export async function getAssistantThreadAction(
    id: string,
): Promise<ActionResult<Schemas['AssistantThreadDetail']>> {
    return runAction(() =>
        api<Schemas['AssistantThreadDetail']>(
            `/assistant/threads/${encodeURIComponent(id)}`,
        ).then((r) => r.data),
    );
}

/** Starts a chat. */
export async function createAssistantThreadAction(): Promise<
    ActionResult<Thread>
> {
    return runAction(() =>
        api<Thread>('/assistant/threads', { method: 'POST', body: {} }).then(
            (r) => r.data,
        ),
    );
}

/** Changes a chat's name, icon or colour. */
export async function editAssistantThreadAction(
    id: string,
    change: Schemas['AssistantThreadInput'],
): Promise<ActionResult<Thread>> {
    return runAction(
        () =>
            api<Thread>(`/assistant/threads/${encodeURIComponent(id)}`, {
                method: 'PATCH',
                body: change,
            }).then((r) => r.data),
        (await getT())('assistant.look.saved'),
    );
}

/** Ora's names, icon and colour for a chat; `again` uses AI credits. */
export async function suggestAssistantLookAction(
    id: string,
    again: boolean,
): Promise<ActionResult<Thread>> {
    return runAction(() =>
        api<Thread>(
            `/assistant/threads/${encodeURIComponent(id)}/suggestions`,
            { method: 'POST', body: { again } },
        ).then((r) => r.data),
    );
}

/** Deletes a chat and its messages. */
export async function deleteAssistantThreadAction(
    id: string,
): Promise<ActionResult> {
    return runAction(
        () =>
            api(`/assistant/threads/${encodeURIComponent(id)}`, {
                method: 'DELETE',
            }).then(() => undefined),
        (await getT())('assistant.removed'),
    );
}

/** How far a file of the assistant is (read or prepared). */
export async function assistantFileAction(
    id: string,
): Promise<ActionResult<Schemas['AssistantFile']>> {
    return runAction(() =>
        api<Schemas['AssistantFile']>(
            `/assistant/files/${encodeURIComponent(id)}`,
        ).then((r) => r.data),
    );
}

/** Takes a file back that was not sent yet. */
export async function removeAssistantFileAction(
    id: string,
): Promise<ActionResult<undefined>> {
    return runAction(() =>
        api(`/assistant/files/${encodeURIComponent(id)}`, {
            method: 'DELETE',
        }).then(() => undefined),
    );
}
