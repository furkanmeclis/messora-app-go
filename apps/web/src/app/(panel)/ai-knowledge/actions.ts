'use server';

import { revalidatePath } from 'next/cache';
import { getT } from '@/i18n/server';
import type { MessageKey } from '@/i18n/translate';
import { isProblem, problemText } from '@/lib/knowledge';
import { runAction } from '@/lib/server/actions';
import { api, ApiError } from '@/lib/server/api';
import type { CursorPage } from '@/lib/paging';
import type { ActionResult, Schemas } from '@/lib/types';

type Source = Schemas['KnowledgeSource'];
type Doc = Schemas['KnowledgeDocument'];

/** runAction, with the reason an address or an entry was refused in words. */
async function run<T>(
    fn: () => Promise<T>,
    message?: string,
): Promise<ActionResult<T>> {
    const t = await getT();
    let field = '';
    let reason = '';
    const r = await runAction(async () => {
        try {
            return await fn();
        } catch (err) {
            const d = err instanceof ApiError ? err.details[0] : undefined;
            if (d?.code && isProblem(t, d.code)) {
                field = d.field ?? '';
                reason = problemText(t, d.code);
            }
            throw err;
        }
    }, message);
    if (r.ok || !reason) return r;
    return { ...r, message: reason, fieldErrors: { [field]: reason } };
}

const changed = () => revalidatePath('/ai-knowledge', 'layout');

export async function previewAction(
    body: Schemas['PreviewKnowledgeWebsiteRequest'],
): Promise<ActionResult<Schemas['KnowledgePreview']>> {
    return run(
        async () =>
            (
                await api<Schemas['KnowledgePreview']>(
                    '/knowledge/sources/preview',
                    { method: 'POST', body },
                )
            ).data,
    );
}

export async function createSourceAction(
    body: Schemas['CreateKnowledgeSourceRequest'],
): Promise<ActionResult<Source>> {
    const t = await getT();
    const r = await run(
        async () =>
            (
                await api<Source>('/knowledge/sources', {
                    method: 'POST',
                    body,
                })
            ).data,
        t('knowledge.created'),
    );
    changed();
    return r;
}

export async function updateSourceAction(
    id: string,
    body: Schemas['UpdateKnowledgeSourceRequest'],
): Promise<ActionResult<Source>> {
    const t = await getT();
    const r = await run(
        async () =>
            (
                await api<Source>(`/knowledge/sources/${id}`, {
                    method: 'PATCH',
                    body,
                })
            ).data,
        t('knowledge.saved'),
    );
    changed();
    return r;
}

export async function refreshSourceAction(id: string): Promise<ActionResult> {
    const t = await getT();
    const r = await run(
        () =>
            api(`/knowledge/sources/${id}/refresh`, { method: 'POST' }).then(
                () => undefined,
            ),
        t('knowledge.refreshing'),
    );
    changed();
    return r;
}

export async function deleteSourceAction(id: string): Promise<ActionResult> {
    const t = await getT();
    const r = await run(
        () =>
            api(`/knowledge/sources/${id}`, { method: 'DELETE' }).then(
                () => undefined,
            ),
        t('knowledge.deleted'),
    );
    changed();
    return r;
}

/** The next chunk of a source's documents. */
export async function documentsAction(
    id: string,
    problems: boolean,
    cursor: string,
): Promise<ActionResult<CursorPage<Doc>>> {
    return run(async () => {
        const q = new URLSearchParams({ limit: '100', cursor });
        if (problems) q.set('problems', 'true');
        const r = await api<Doc[]>(`/knowledge/sources/${id}/documents?${q}`);
        return { items: r.data, next: r.nextCursor };
    });
}

export async function documentAction(
    id: string,
    doc: string,
): Promise<ActionResult<Doc>> {
    return run(
        async () =>
            (await api<Doc>(`/knowledge/sources/${id}/documents/${doc}`)).data,
    );
}

export async function saveEntryAction(
    id: string,
    entry: string | null,
    body: Schemas['KnowledgeEntryInput'],
): Promise<ActionResult<Doc>> {
    const t = await getT();
    const r = await run(
        async () =>
            (
                await api<Doc>(
                    `/knowledge/sources/${id}/entries${entry ? `/${entry}` : ''}`,
                    { method: entry ? 'PUT' : 'POST', body },
                )
            ).data,
        t('knowledge.entries.saved'),
    );
    changed();
    return r;
}

export async function deleteEntryAction(
    id: string,
    entry: string,
): Promise<ActionResult> {
    const t = await getT();
    const r = await run(
        () =>
            api(`/knowledge/sources/${id}/entries/${entry}`, {
                method: 'DELETE',
            }).then(() => undefined),
        t('knowledge.entries.deleted'),
    );
    changed();
    return r;
}

/** Whether an AI profile searches the knowledge base, and in what. */
export async function updateProfileAction(
    id: string,
    body: Schemas['UpdateKnowledgeProfileRequest'],
): Promise<ActionResult> {
    const t = await getT();
    const r = await run(
        () =>
            api(`/knowledge/profiles/${id}`, { method: 'PUT', body }).then(
                () => undefined,
            ),
        t('knowledge.saved'),
    );
    changed();
    return r;
}

export async function askAction(
    body: Schemas['AskKnowledgeRequest'],
): Promise<ActionResult<Schemas['KnowledgeAnswer']>> {
    return run(
        async () =>
            (
                await api<Schemas['KnowledgeAnswer']>('/knowledge/ask', {
                    method: 'POST',
                    body,
                })
            ).data,
    );
}

type Question = Schemas['UnansweredQuestion'];

/** A change of the unanswered questions, with what to say when it worked. */
async function change<T = undefined>(
    path: string,
    body: unknown,
    message: MessageKey | undefined,
    method: 'POST' | 'DELETE' = 'POST',
): Promise<ActionResult<T>> {
    const t = await getT();
    const r = await run(
        async () => (await api<T>(`/knowledge${path}`, { method, body })).data,
        message && t(message),
    );
    changed();
    return r;
}

/** What adding an answer would do; adds nothing. */
export async function checkAnswerAction(
    id: string,
    body: Schemas['CheckQuestionAnswerRequest'],
): Promise<ActionResult<Schemas['QuestionAnswerCheck']>> {
    return run(
        async () =>
            (
                await api<Schemas['QuestionAnswerCheck']>(
                    `/knowledge/questions/${id}/answers/check`,
                    { method: 'POST', body },
                )
            ).data,
    );
}

/** Adds an answer, or sends it for approval. */
export async function addAnswerAction(
    id: string,
    body: Schemas['AddQuestionAnswerRequest'],
    needsApproval: boolean,
) {
    return change<Schemas['QuestionAnswer']>(
        `/questions/${id}/answers`,
        body,
        needsApproval
            ? 'knowledge.answering.sent'
            : 'knowledge.answering.added',
    );
}

export async function approveAnswerAction(
    id: string,
    body: Schemas['ApproveQuestionAnswerRequest'],
) {
    return change(`/answers/${id}/approve`, body, 'knowledge.answering.added');
}

export async function rejectAnswerAction(id: string, reason: string) {
    return change(
        `/answers/${id}/reject`,
        { reason },
        'knowledge.answering.rejected',
    );
}

export async function withdrawAnswerAction(id: string) {
    return change(
        `/answers/${id}`,
        undefined,
        'knowledge.answering.withdrawn',
        'DELETE',
    );
}

export async function closeQuestionAction(id: string) {
    return change(
        `/questions/${id}/close`,
        undefined,
        'knowledge.unanswered.closed',
    );
}

export async function reopenQuestionAction(id: string) {
    return change(
        `/questions/${id}/reopen`,
        undefined,
        'knowledge.unanswered.reopened',
    );
}

/** Joins two questions; the caller offers to undo it. */
export async function mergeQuestionsAction(id: string, other: string) {
    return change<Schemas['MergedQuestion']>(
        `/questions/${id}/merge`,
        { question_id: other },
        undefined,
    );
}

export async function splitQuestionAction(
    id: string,
    wordings: string[],
    undo: boolean,
) {
    return change<Schemas['UnansweredQuestionDetail']>(
        `/questions/${id}/split`,
        { wording_ids: wordings },
        undo ? 'knowledge.unanswered.undone' : 'knowledge.unanswered.takenOut',
    );
}

export async function keepApartAction(id: string, other: string) {
    return change(
        `/questions/${id}/keep-apart`,
        { question_id: other },
        undefined,
    );
}

/** A question with its different wordings. */
export async function questionAction(
    id: Question['id'],
): Promise<ActionResult<Schemas['UnansweredQuestionDetail']>> {
    return run(
        async () =>
            (
                await api<Schemas['UnansweredQuestionDetail']>(
                    `/knowledge/questions/${id}`,
                )
            ).data,
    );
}
