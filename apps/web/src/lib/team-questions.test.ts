import assert from 'node:assert/strict';
import test from 'node:test';
import {
    changesQuestions,
    first,
    phaseOf,
    timeLeft,
    waiting,
    type TeamQuestion,
} from './team-questions.ts';

const at = (min: number) => new Date(min * 60_000).toISOString();
const ms = (min: number) => min * 60_000;
const q = (over: Partial<TeamQuestion> = {}) =>
    ({
        id: 'q',
        status: 'open',
        claimed_by: null,
        claim_until: null,
        release_at: null,
        extended: false,
        expires_at: at(10),
        ...over,
    }) as TeamQuestion;
const claimed = q({
    status: 'claimed',
    claimed_by: { id: 'ali', name: 'Ali' },
    claim_until: at(5),
    release_at: at(7),
});

test('5 and 7 minutes of a claim', () => {
    assert.equal(phaseOf(q(), 'ali', 0), 'open');
    assert.equal(phaseOf(claimed, 'ali', ms(4)), 'mine');
    assert.equal(phaseOf(claimed, 'veli', ms(4)), 'colleague');
    assert.equal(phaseOf(claimed, 'ali', ms(5)), 'still');
    assert.equal(phaseOf(claimed, 'veli', ms(6)), 'colleague');
    // The task that opens it again may be a moment late.
    assert.equal(phaseOf(claimed, 'ali', ms(7)), 'open');
    const more = { ...claimed, extended: true, claim_until: at(7) };
    assert.equal(phaseOf(more, 'ali', ms(6)), 'mine');
});

test('the time left', () => {
    assert.equal(timeLeft(at(10), ms(5.5)), '4:30');
    assert.equal(timeLeft(at(10), ms(11)), '0:00');
    assert.deepEqual(waiting([q()], ms(10)), []);
    assert.equal(waiting([q()], ms(9)).length, 1);
});

test('the member’s own question comes first', () => {
    const mine = { ...claimed, id: 'mine', expires_at: at(12) };
    const soon = q({ id: 'soon', expires_at: at(8) });
    assert.equal(first([soon, mine], 'ali', 0)?.id, 'mine');
    assert.equal(first([mine, soon], 'veli', 0)?.id, 'soon');
    assert.equal(first([], 'ali', 0), undefined);
});

test('what makes the page read them again', () => {
    assert.ok(changesQuestions({ type: 'team_question.updated' }));
    assert.ok(
        changesQuestions({
            type: 'notification.created',
            kind: 'assistant.team_question',
        }),
    );
    assert.ok(
        !changesQuestions({
            type: 'notification.created',
            kind: 'campaign.finished',
        }),
    );
});
