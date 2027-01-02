import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AssistantPart } from './assistant.ts';
import { groupSteps, isGroup, stepsSummary } from './assistant-steps.ts';

const tool = (
    id: string,
    state: AssistantPart['state'],
    more: Partial<AssistantPart> = {},
): AssistantPart => ({
    type: 'tool',
    id,
    name: 'search_contacts',
    state,
    ...more,
});
const text: AssistantPart = { type: 'text', text: 'x' };
const shape = (parts: AssistantPart[], streaming = false) =>
    groupSteps(parts, streaming).map((x) =>
        isGroup(x)
            ? `${x.steps.map((s) => s.id).join('+')}${x.live ? '…' : ''}`
            : (x.id ?? x.type),
    );

test('reads in a row are one group, the last one is live', () => {
    const parts = [
        tool('a', 'done'),
        tool('b', 'done'),
        text,
        tool('c', 'running'),
    ];
    assert.deepEqual(shape(parts, true), ['a+b', 'text', 'c…']);
    assert.deepEqual(shape(parts), ['a+b', 'text', 'c']);
    assert.deepEqual(shape([tool('a', 'done'), text], true), ['a', 'text']);
});

test('what changes something or waits stands for itself', () => {
    assert.deepEqual(
        shape([
            tool('a', 'done'),
            tool('w', 'done', { write: true }),
            tool('p', 'pending'),
            tool('b', 'done'),
        ]),
        ['a', 'w', 'p', 'b'],
    );
});

test('a group says how it went and how long it took', () => {
    assert.deepEqual(
        stepsSummary([
            tool('a', 'done', { duration_ms: 1400 }),
            tool('b', 'error', { duration_ms: 1400 }),
            tool('c', 'denied'),
        ]),
        { total: 3, failed: 1, skipped: 1, seconds: 3 },
    );
    assert.equal(
        stepsSummary([tool('a', 'done', { duration_ms: 20 })]).seconds,
        1,
    );
    assert.equal(stepsSummary([tool('a', 'done')]).seconds, null);
});
