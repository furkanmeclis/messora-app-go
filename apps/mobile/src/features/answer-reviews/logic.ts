import type { Schemas } from '@/api/client';
import type { MessageKey } from '@/i18n/translate';

export type Review = Schemas['AnswerReview'];
export type ReviewState = Schemas['AnswerReviewState'];
export type ReviewTopic = Schemas['AnswerReviewTopic'];

export const VIEWS = ['mine', 'topics', 'objections', 'settings'] as const;
export type View = (typeof VIEWS)[number];

/** Whether More lists the answer reviews for this member. */
export function shown(s: ReviewState | null | undefined): boolean {
    return (
        !!s &&
        (s.enabled ||
            s.reviews > 0 ||
            s.objections > 0 ||
            (s.available && s.can_change))
    );
}

/** The views a member has: topics and objections are for who decides. */
export function viewsOf(s: ReviewState | null | undefined): readonly View[] {
    return VIEWS.filter(
        (v) => s?.can_decide || (v !== 'topics' && v !== 'objections'),
    );
}

export type Finding = {
    key: 'helped' | 'tone' | 'facts';
    label: MessageKey;
    word: MessageKey;
    /** Worth a look: the word stands out (never as a colour alone). */
    look: boolean;
    /** Nothing can be said about it. */
    unknown: boolean;
    reason: string;
};

/** What a review says, each word with its reason. */
export function findings(r: Review): Finding[] {
    return [
        {
            key: 'helped',
            label: 'answerReviews.helped.label',
            word: `answerReviews.helped.${r.helped}`,
            look: r.helped === 'partly' || r.helped === 'no',
            unknown: r.helped === 'unknown',
            reason: r.helped_reason,
        },
        {
            key: 'tone',
            label: 'answerReviews.tone.label',
            word: `answerReviews.tone.${r.tone}`,
            look: r.tone === 'adjust',
            unknown: r.tone === 'unknown',
            reason: r.tone_reason,
        },
        {
            key: 'facts',
            label: 'answerReviews.facts.label',
            word: `answerReviews.facts.${r.facts}`,
            look: r.facts === 'contradicts',
            unknown: r.facts === 'unknown',
            reason: r.facts_reason,
        },
    ];
}
