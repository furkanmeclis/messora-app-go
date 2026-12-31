import {
    keepPreviousData,
    useMutation,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query';

import { unwrap, type Schemas } from '@/api/client';
import { qk } from '@/api/keys';
import { useApi } from '@/api/use-api';

export type Question = Schemas['UnansweredQuestion'];
export type AnswerCheck = Schemas['QuestionAnswerCheck'];

/** Which questions the list shows (the API's status). */
export const SHOWN = ['open', 'waiting', 'closed'] as const;
export type Shown = (typeof SHOWN)[number];

/** Questions the AI could not answer, most asked first. */
export function useQuestions(status: Shown, q: string) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: qk.questions(ws.id, { status, q }),
        placeholderData: keepPreviousData,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/knowledge/questions', {
                        params: { query: { status, ...(q ? { q } : {}) } },
                    }),
                )
            ).data,
    });
}

/** What adding an answer would do; adds nothing. */
export function useCheckAnswer(questionId: string) {
    const { api } = useApi();
    return useMutation({
        mutationFn: async (body: Schemas['CheckQuestionAnswerRequest']) =>
            (
                await unwrap(
                    api.POST(
                        '/knowledge/questions/{questionId}/answers/check',
                        {
                            params: { path: { questionId } },
                            body,
                        },
                    ),
                )
            ).data,
    });
}

export type QuestionChange =
    | { do: 'close' }
    | { do: 'reopen' }
    | { do: 'answer'; check: AnswerCheck }
    | { do: 'approve'; answerId: string; check: AnswerCheck }
    | { do: 'reject'; answerId: string; reason: string }
    | { do: 'withdraw'; answerId: string };

/** Everything that changes a question. Nothing goes to a customer. */
export function useChangeQuestion(questionId: string) {
    const { api, ws } = useApi();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (c: QuestionChange): Promise<unknown> => {
            const question = { params: { path: { questionId } } };
            if (c.do === 'close')
                return unwrap(
                    api.POST(
                        '/knowledge/questions/{questionId}/close',
                        question,
                    ),
                );
            if (c.do === 'reopen')
                return unwrap(
                    api.POST(
                        '/knowledge/questions/{questionId}/reopen',
                        question,
                    ),
                );
            if (c.do === 'answer')
                return unwrap(
                    api.POST('/knowledge/questions/{questionId}/answers', {
                        ...question,
                        body: { ...words(c.check), scope: 'general' },
                    }),
                );
            const answer = { params: { path: { answerId: c.answerId } } };
            if (c.do === 'approve')
                return unwrap(
                    api.POST('/knowledge/answers/{answerId}/approve', {
                        ...answer,
                        body: words(c.check),
                    }),
                );
            if (c.do === 'reject')
                return unwrap(
                    api.POST('/knowledge/answers/{answerId}/reject', {
                        ...answer,
                        body: { reason: c.reason },
                    }),
                );
            return unwrap(api.DELETE('/knowledge/answers/{answerId}', answer));
        },
        // Also after a failure: a colleague may have been faster.
        onSettled: () =>
            queryClient.invalidateQueries({ queryKey: qk.questions(ws.id) }),
    });
}

/** What was shown is what is added, with the warnings that were shown. */
const words = (c: AnswerCheck) => ({
    question: c.question,
    answer: c.answer,
    accepted_warnings: c.warnings,
    ...(c.source_id ? { source_id: c.source_id } : { list_name: c.list_name }),
});
