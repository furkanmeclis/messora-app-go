import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dockWidths } from './use-dock.ts';

test('panels sit beside the page while it keeps its minimum width', () => {
    assert.deepEqual(dockWidths(1200, 0, 0), { assistant: 0, sheet: 0 });
    assert.deepEqual(dockWidths(1200, 0, 520), { assistant: 0, sheet: 520 });
    // The assistant keeps its place; the drawer floats when both do not fit.
    assert.deepEqual(dockWidths(1200, 420, 520), { assistant: 420, sheet: 0 });
    assert.deepEqual(dockWidths(1600, 420, 520), {
        assistant: 420,
        sheet: 520,
    });
    assert.deepEqual(dockWidths(800, 420, 0), { assistant: 0, sheet: 0 });
});
