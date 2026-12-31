import type { Schemas } from './types';

/**
 * Questions between two members through Ora (docs/ASSISTANT.md "Asking a
 * colleague"). Pure: unit-tested.
 */
export type ColleagueQuestion = Schemas['ColleagueQuestion'];
export type Colleague = Schemas['Colleague'];

/** What waits for the member's answer, oldest first. */
export const forMe = (list: readonly ColleagueQuestion[]) =>
    list.filter((q) => !q.mine && q.status === 'waiting');

/** Their own questions that ended and that they have not read. */
export const unread = (list: readonly ColleagueQuestion[]) =>
    list.filter(
        (q) =>
            q.mine &&
            q.status !== 'waiting' &&
            q.status !== 'withdrawn' &&
            !q.seen,
    );

/** Whether a realtime event may have changed the questions. */
export const changesColleagueQuestions = (e: { type: string }) =>
    e.type === 'colleague_question.updated';

/** When a question belongs in the chat: when it ended, or was asked. */
export const momentOf = (q: ColleagueQuestion) => q.closed_at ?? q.created_at;

/**
 * The questions of a chat by the message they follow: the last one from
 * before their moment, else the first. Oldest first.
 */
export function afterMessages(
    questions: readonly ColleagueQuestion[],
    messages: readonly { id: string; created_at: string }[],
): Map<string, ColleagueQuestion[]> {
    const out = new Map<string, ColleagueQuestion[]>();
    const sorted = [...questions].sort(
        (a, b) => Date.parse(momentOf(a)) - Date.parse(momentOf(b)),
    );
    for (const q of sorted) {
        const at = Date.parse(momentOf(q));
        const before = messages.filter((m) => Date.parse(m.created_at) <= at);
        const id = (before.at(-1) ?? messages[0])?.id;
        if (id) out.set(id, [...(out.get(id) ?? []), q]);
    }
    return out;
}

/** "Agent · Sales": tells two people of one name apart. */
export const colleagueDetail = (
    c: Pick<Colleague, 'departments'>,
    role: string,
) => [role, ...c.departments].filter(Boolean).join(' · ');
