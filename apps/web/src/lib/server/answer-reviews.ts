import 'server-only';
import { cache } from 'react';
import type { AnswerReviewState } from '@/lib/answer-reviews';
import type { Me } from '@/lib/types';
import { api, ApiError } from './api';

/** Whether the team's answers are reviewed and what the member may do; null
 * when it is not theirs to know (a support session) or cannot be read: the
 * panel works without. */
export const answerReviewState = cache(
    async (me: Me): Promise<AnswerReviewState | null> => {
        if (me.mfa_required || me.support) return null;
        try {
            return (await api<AnswerReviewState>('/answer-reviews/state')).data;
        } catch (err) {
            if (!(err instanceof ApiError))
                console.error('answer reviews', err);
            return null;
        }
    },
);
