import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    asksToRun,
    assignedButtons,
    type ButtonAutomation,
} from './button-automations.ts';

const b = (state: ButtonAutomation['state']): ButtonAutomation => ({
    button_text: state,
    state,
});

test('shows the buttons something was assigned to', () => {
    assert.deepEqual(
        assignedButtons([b('unassigned'), b('ready'), b('deleted')]).map(
            (x) => x.state,
        ),
        ['ready', 'deleted'],
    );
});

test('asks only when an automation could run', () => {
    assert.equal(asksToRun([b('unassigned')]), false);
    assert.equal(asksToRun([b('deleted'), b('button_missing')]), false);
    assert.equal(asksToRun([b('deleted'), b('inactive')]), true);
    assert.equal(asksToRun([b('ready')]), true);
});
