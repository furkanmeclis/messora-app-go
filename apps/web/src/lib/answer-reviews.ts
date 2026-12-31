import type { Schemas } from './types';

export type AnswerReviewState = Schemas['AnswerReviewState'];
export type AnswerReview = Schemas['AnswerReview'];
export type AnswerReviewTopic = Schemas['AnswerReviewTopic'];

export const VIEWS = ['mine', 'topics', 'objections', 'settings'] as const;
export type View = (typeof VIEWS)[number];

/** Whether the section is in the menu: while answers are reviewed, while
 * something of the member's is kept or waits for them, and for who can
 * switch the reviews on. Until the platform made them available nobody
 * reads of them. */
export function reviewsShown(s: AnswerReviewState | null): boolean {
    return (
        !!s &&
        (s.enabled ||
            s.reviews > 0 ||
            s.objections > 0 ||
            ((s.available || s.needs_permit) && s.can_change))
    );
}

/** The parts of the page the member may open. */
export function viewsOf(s: AnswerReviewState): View[] {
    return VIEWS.filter((v) =>
        v === 'mine'
            ? true
            : v === 'settings'
              ? s.can_change
              : s.can_decide && (s.enabled || s.objections > 0),
    );
}

/** The part an address names, or the first one. */
export function viewOf(s: AnswerReviewState, asked: string | undefined): View {
    return viewsOf(s).find((v) => v === asked) ?? 'mine';
}

/** The lines of the member-facing text: what, why, how long, their rights. */
export function aboutLines(managers: boolean) {
    return [
        'purpose',
        'scope',
        'never',
        managers ? 'managers' : 'private',
        'keep',
        'rights',
    ] as const;
}
