import type { Schemas } from '@/api/client';

/*
 * Questions between two members through Ora (docs/ASSISTANT.md "Asking a
 * colleague"). Pure: the same rules as the panel's lib/colleague-questions.ts.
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

const momentOf = (q: ColleagueQuestion) =>
    Date.parse(q.closed_at ?? q.created_at);

/**
 * The questions of a chat by the message they follow: the last one from
 * before they ended (or were asked), else the first. Oldest first.
 */
export function afterMessages(
    questions: readonly ColleagueQuestion[],
    messages: readonly { id: string; created_at: string }[],
): Map<string, ColleagueQuestion[]> {
    const out = new Map<string, ColleagueQuestion[]>();
    for (const q of [...questions].sort((a, b) => momentOf(a) - momentOf(b))) {
        const before = messages.filter(
            (m) => Date.parse(m.created_at) <= momentOf(q),
        );
        const id = (before.at(-1) ?? messages[0])?.id;
        if (id) out.set(id, [...(out.get(id) ?? []), q]);
    }
    return out;
}
