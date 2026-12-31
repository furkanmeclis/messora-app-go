import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chatFacts, NO_FACTS, oraState, type OraFacts } from './ora-state.ts';

const at = (f: Partial<OraFacts>) => oraState({ ...NO_FACTS, ...f });

test('the most important state shows', () => {
    const all: OraFacts = {
        off: true,
        problem: true,
        questions: 2,
        colleagues: 0,
        approvals: 1,
        working: true,
        news: true,
        done: true,
    };
    assert.equal(oraState(all), 'off');
    assert.equal(oraState({ ...all, off: false }), 'problem');
    assert.equal(at({ questions: 1, approvals: 1, working: true }), 'question');
    assert.equal(at({ colleagues: 1, off: true }), 'question');
    assert.equal(at({ approvals: 1, working: true, news: true }), 'approval');
    assert.equal(at({ working: true, news: true }), 'working');
    assert.equal(at({ news: true }), 'news');
    assert.equal(at({}), 'idle');
});

test('done never hides a waiting question or approval', () => {
    assert.equal(at({ done: true }), 'done');
    assert.equal(at({ done: true, news: true }), 'done');
    assert.equal(at({ done: true, questions: 1 }), 'question');
    assert.equal(at({ done: true, approvals: 1 }), 'approval');
});

test('what the open chat says', () => {
    const chat = {
        available: true,
        running: false,
        error: null,
        messages: [
            {
                parts: [
                    { type: 'text' },
                    { type: 'tool', state: 'pending' },
                    { type: 'tool', state: 'done' },
                    // A question of the chat is not wired to the icon yet.
                    { type: 'question', state: 'pending' },
                ],
            },
        ],
    };
    assert.deepEqual(chatFacts(chat), {
        off: false,
        problem: false,
        approvals: 1,
        working: false,
    });
    assert.equal(chatFacts({ ...chat, error: 'network' }).problem, true);
    assert.deepEqual(
        chatFacts({ ...chat, messages: [], error: 'AI_CREDITS_EXHAUSTED' }),
        { off: true, problem: false, approvals: 0, working: false },
    );
    assert.equal(chatFacts({ ...chat, available: false }).off, true);
    assert.equal(chatFacts({ ...chat, available: null }).off, false);
});
