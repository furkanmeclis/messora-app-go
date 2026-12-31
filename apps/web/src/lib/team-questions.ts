import type { Schemas } from '@/lib/types';

/*
 * The AI's questions to the team (docs/AI.md "Ask the team"). Pure:
 * unit-tested; the card is in components/team-questions.
 */
export type TeamQuestion = Schemas['TeamQuestion'];

/** What the card offers the member. */
export type Phase =
    /** Nobody is on it. */
    | 'open'
    /** A colleague is. */
    | 'colleague'
    /** The member is. */
    | 'mine'
    /** The member is, and their five minutes are over. */
    | 'still';

export function phaseOf(q: TeamQuestion, me: string, now: number): Phase {
    if (q.status !== 'claimed' || !q.claimed_by) return 'open';
    if (q.release_at && now >= Date.parse(q.release_at)) return 'open';
    if (q.claimed_by.id !== me) return 'colleague';
    return q.claim_until && now >= Date.parse(q.claim_until) && !q.extended
        ? 'still'
        : 'mine';
}

/** How far this device's clock is behind the server's. */
export const clockOffset = (q: TeamQuestion, now: number) =>
    Date.parse(q.server_time) - now;

/** "4:05"; never below zero. */
export function timeLeft(until: string, now: number): string {
    const s = Math.max(0, Math.ceil((Date.parse(until) - now) / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Those whose ten minutes are not over: the server hands the rest over. */
export const waiting = (list: TeamQuestion[], now: number) =>
    list.filter((q) => now < Date.parse(q.expires_at));

/** The member's own question first, else the one with the least time left. */
export function first(
    list: TeamQuestion[],
    me: string,
    now: number,
): TeamQuestion | undefined {
    const rank = (q: TeamQuestion) =>
        ({ still: 0, mine: 0, open: 1, colleague: 2 })[phaseOf(q, me, now)];
    return [...list].sort(
        (a, b) => rank(a) - rank(b) || a.expires_at.localeCompare(b.expires_at),
    )[0];
}

/** Events after which the questions are read again. The notifications reach
 * members whose department's channel the page does not follow. */
export const changesQuestions = (e: {
    type: string;
    kind?: unknown;
    coalesced?: unknown;
}) =>
    e.type === 'team_question.updated' ||
    e.type === 'message.created' ||
    (e.type === 'notification.created' &&
        e.kind === 'assistant.team_question') ||
    e.type === 'notification.read';
