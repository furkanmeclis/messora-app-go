'use server';

import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { runAction } from '@/lib/server/actions';
import type { ActionResult, Schemas } from '@/lib/types';

type Question = Schemas['ColleagueQuestion'];
type Settings = Schemas['ColleagueQuestionSettings'];

/** answer, unknown, withdraw or forward. */
export async function colleagueQuestionAction(
    id: string,
    what: 'answer' | 'unknown' | 'withdraw' | 'forward',
    body: Record<string, unknown> = {},
): Promise<ActionResult<Question>> {
    const withBody = what === 'answer' || what === 'unknown';
    return runAction(() =>
        api<Question>(
            `/colleague-questions/${encodeURIComponent(id)}/${what}`,
            { method: 'POST', ...(withBody ? { body } : {}) },
        ).then((r) => r.data),
    );
}

export async function seenColleagueQuestionsAction(
    thread: string,
): Promise<ActionResult<undefined>> {
    return runAction(() =>
        api('/colleague-questions/seen', {
            method: 'POST',
            body: { thread_id: thread },
        }).then(() => undefined),
    );
}

export async function colleaguesAction(): Promise<
    ActionResult<Schemas['Colleague'][]>
> {
    return runAction(() =>
        api<Schemas['Colleague'][]>('/colleagues').then((r) => r.data ?? []),
    );
}

export async function takeColleagueQuestionsAction(
    takes: boolean,
): Promise<ActionResult<Settings>> {
    const t = await getT();
    return runAction(
        () =>
            api<Settings>('/colleague-questions/settings', {
                method: 'PUT',
                body: { takes_questions: takes },
            }).then((r) => r.data),
        t('colleagueQuestions.setting.saved'),
    );
}
