import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    type FlowNode,
    leftField,
    makeEdge,
    TRIGGER_ID,
    validateGraph,
} from './graph.ts';
import { type EditorStep, newStep, type stepProblems } from './model.ts';

// Messages are not needed: keys stand in for them.
const t = ((key: string) => key) as unknown as Parameters<
    typeof stepProblems
>[1];

const at = { x: 0, y: 0 };
const flow = (step: EditorStep) => ({
    nodes: [
        { id: TRIGGER_ID, type: 'trigger', position: at, data: {} },
        { id: step.id, type: 'step', position: at, data: { step } },
    ] as FlowNode[],
    edges: [makeEdge(TRIGGER_ID, 'out', step.id)],
});

const problemsOf = (step: EditorStep, left?: string[], connected = true) => {
    const { nodes, edges } = flow(step);
    return (
        validateGraph(
            nodes,
            connected ? edges : [],
            t,
            undefined,
            undefined,
            left && { id: step.id, left },
        ).nodes[step.id] ?? []
    );
};

test('a step just added is not wrong before anything was typed', () => {
    const reply = newStep('reply');
    assert.equal(problemsOf(reply).length, 1);
    assert.deepEqual(problemsOf(reply, []), []);
    // Its field was left empty.
    assert.equal(problemsOf(reply, ['text']).length, 1);
    // A missing branch waits until the step is left.
    const condition = newStep('condition');
    assert.deepEqual(problemsOf(condition, []), []);
    assert.deepEqual(problemsOf(condition, ['if-value']).length, 1);
    assert.equal(problemsOf(condition).length, 2);
    // Dropped beside the flow: said at once.
    assert.deepEqual(problemsOf(reply, [], false), [
        'automations.problems.orphan',
    ]);
});

test('an input belongs to the problem of its field', () => {
    assert.ok(leftField(['if-value'], 'if.value'));
    assert.ok(leftField(['text'], 'text'));
    assert.ok(!leftField(['subject'], 'text'));
});
