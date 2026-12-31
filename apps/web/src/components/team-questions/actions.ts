'use server';

import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import type { ActionResult, Schemas } from '@/lib/types';

type Question = Schemas['TeamQuestion'];
type Check = Schemas['QuestionAnswerCheck'];

const path = (id: string, what = '') =>
    `/team-questions/${encodeURIComponent(id)}${what}`;

export async function teamQuestionAction(
    id: string,
): Promise<ActionResult<Question>> {
    return runAction(() => api<Question>(path(id)).then((r) => r.data));
}

/** claim, extend, release, answer or takeover. */
export async function changeTeamQuestionAction(
    id: string,
    what: 'claim' | 'extend' | 'release' | 'answer' | 'takeover',
    body: Record<string, unknown> = {},
): Promise<ActionResult<Question>> {
    return runAction(() =>
        api<Question>(path(id, `/${what}`), { method: 'POST', body }).then(
            (r) => r.data,
        ),
    );
}

export async function sameQuestionsAction(
    id: string,
): Promise<ActionResult<Schemas['SameQuestion'][]>> {
    return runAction(() =>
        api<Schemas['SameQuestion'][]>(path(id, '/same')).then(
            (r) => r.data ?? [],
        ),
    );
}

export async function answerSameAction(
    id: string,
    body: Schemas['AnswerSameQuestionsRequest'],
): Promise<ActionResult<Schemas['SameAnswerResult'][]>> {
    return runAction(() =>
        api<Schemas['SameAnswerResult'][]>(path(id, '/same'), {
            method: 'POST',
            body,
        }).then((r) => r.data),
    );
}

const line = (id: string) =>
    `/knowledge/questions/${encodeURIComponent(id)}/answers`;

/** What adding the answer to the knowledge base would do; adds nothing. */
export async function checkSaveAction(
    knowledgeQuestion: string,
    question: string,
    answer: string,
): Promise<ActionResult<Check>> {
    return runAction(() =>
        api<Check>(`${line(knowledgeQuestion)}/check`, {
            method: 'POST',
            body: { question, answer },
        }).then((r) => r.data),
    );
}

/** Adds what checkSaveAction showed, or sends it for approval. */
export async function saveAnswerAction(
    knowledgeQuestion: string,
    check: Check,
): Promise<ActionResult<undefined>> {
    const t = await getT();
    return runAction(
        () =>
            api(line(knowledgeQuestion), {
                method: 'POST',
                body: {
                    question: check.question,
                    answer: check.answer,
                    accepted_warnings: check.warnings,
                    scope: 'general',
                    ...(check.source_id
                        ? { source_id: check.source_id }
                        : { list_name: check.list_name }),
                },
            }).then(() => undefined),
        t(
            check.needs_approval
                ? 'teamQuestions.knowledge.proposed'
                : 'teamQuestions.knowledge.added',
        ),
    );
}
