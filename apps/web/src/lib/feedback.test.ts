import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    asked,
    busyPath,
    finishedWork,
    missingScores,
    moduleOfPath,
    quiet,
    toRequest,
    type Form,
} from './feedback.ts';

test('pages belong to their module', () => {
    assert.equal(moduleOfPath('/inbox'), 'inbox');
    assert.equal(moduleOfPath('/contacts/groups/1'), 'contacts');
    assert.equal(moduleOfPath('/ai-profiles/1'), 'ai-agents');
    assert.equal(moduleOfPath('/'), null);
    assert.equal(moduleOfPath('/settings/billing'), null);
    assert.equal(moduleOfPath('/inboxes'), null);
});

test('no invitation while preparing a campaign or paying', () => {
    for (const p of [
        '/campaigns/new',
        '/campaigns/1/edit',
        '/settings/billing',
        '/settings/billing/payment-failed',
        '/settings/plan',
        '/templates/new',
        '/automations/1',
    ])
        assert.ok(busyPath(p), p);
    for (const p of ['/', '/campaigns', '/campaigns/1', '/automations'])
        assert.ok(!busyPath(p), p);
});

test('the assistant finished something only when nothing is left to decide', () => {
    type M = Parameters<typeof finishedWork>[0];
    const step = { type: 'tool', state: 'done' };
    const m = (parts: object[], over: object = {}) =>
        finishedWork({
            status: 'complete',
            error_code: null,
            parts,
            ...over,
        } as unknown as M);
    assert.ok(m([step, { type: 'text', text: 'Done.' }]));
    // Only talk, a failed step, a stopped or failed run.
    assert.ok(!m([{ type: 'text', text: 'Hello' }]));
    assert.ok(!m([{ type: 'tool', state: 'error' }]));
    assert.ok(!m([step], { status: 'cancelled' }));
    assert.ok(!m([step], { error_code: 'MAX_STEPS' }));
    // Something waits for the person.
    assert.ok(!m([step, { type: 'tool', state: 'pending' }]));
    assert.ok(!m([step, { type: 'question', question: { state: 'open' } }]));
    assert.ok(m([step, { type: 'question', question: { state: 'answered' } }]));
});

test('an invitation waits for a quiet moment', () => {
    const calm = {
        path: '/campaigns',
        visible: true,
        window: false,
        writing: false,
        sinceKeyMs: 60_000,
    };
    assert.ok(quiet(calm));
    assert.ok(!quiet({ ...calm, path: '/campaigns/new' }));
    assert.ok(!quiet({ ...calm, visible: false }));
    assert.ok(!quiet({ ...calm, window: true }));
    assert.ok(!quiet({ ...calm, writing: true }));
    assert.ok(!quiet({ ...calm, sinceKeyMs: 29_000 }));
});

const q = (key: string, below: number | null = null) => ({
    key,
    type: 'text' as const,
    text: key,
    below,
});
const score = {
    key: 'score',
    type: 'score' as const,
    text: 'score',
    below: null,
};
const form: Form = {
    kind: 'module',
    version: 3,
    parts: [
        {
            module: 'inbox',
            unused: false,
            questions: [q('liked'), score, q('struggle', 6), q('wish')],
        },
    ],
    publish: {
        version: 2,
        text: 'May we?',
        answer_key: 'liked',
        displays: [{ key: 'anonymous', shown_as: '' }],
    },
    listing: null,
};

test('what was hard is asked below 6 only', () => {
    assert.ok(asked(q('struggle', 6), 5));
    assert.ok(!asked(q('struggle', 6), 6));
    assert.ok(!asked(q('struggle', 6), undefined));
    assert.ok(asked(q('wish'), undefined));
    const answers = { struggle: ' Slow ', wish: 'Labels' };
    assert.deepEqual(toRequest(form, [{ score: 5, answers }], true, ['a']), {
        kind: 'module',
        version: 3,
        invited: true,
        parts: [
            {
                module: 'inbox',
                score: 5,
                answers: { struggle: 'Slow', wish: 'Labels' },
            },
        ],
        attachment_ids: ['a'],
    });
    assert.deepEqual(
        toRequest(form, [{ score: 6, answers }], false, []).parts[0]!.answers,
        { wish: 'Labels' },
    );
});

test('only a ticked box publishes, and only the answer as written', () => {
    const draft = { score: 9, answers: { liked: ' All in one ' } };
    assert.equal(
        toRequest(form, [draft], false, []).parts[0]!.publish,
        undefined,
    );
    assert.deepEqual(
        toRequest(form, [{ ...draft, publish: 'anonymous' }], false, [])
            .parts[0]!.publish,
        { version: 2, display: 'anonymous', text: 'All in one' },
    );
    assert.equal(
        toRequest(
            form,
            [{ score: 9, answers: {}, publish: 'anonymous' }],
            false,
            [],
        ).parts[0]!.publish,
        undefined,
    );
});

test('a module that was not used needs no score', () => {
    const f: Form = {
        ...form,
        kind: 'periodic',
        parts: [
            form.parts[0]!,
            {
                module: 'library',
                unused: true,
                questions: [q('unused')],
            },
        ],
    };
    assert.deepEqual(missingScores(f, []), [0]);
    assert.deepEqual(missingScores(f, [{ score: 1, answers: {} }]), []);
    assert.deepEqual(
        toRequest(f, [{ score: 1, answers: {} }], false, []).parts[1],
        { module: 'library', unused: true, answers: {} },
    );
});
