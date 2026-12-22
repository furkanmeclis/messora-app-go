import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    graceTotals,
    includedDisabled,
    matrixPatch,
    matrixRows,
    setCell,
    type Cell,
} from './extension-matrix.ts';

const list = [
    { key: 'webhooks', name: 'Webhooks', requires: [] },
    {
        key: 'mcp-campaigns',
        name: 'Campaign tools',
        package: 'mcp',
        requires: ['mcp'],
    },
    { key: 'mcp', name: 'MCP', requires: [] },
    { key: 'public-api', name: 'Public API', requires: [] },
    {
        key: 'mcp-inbox',
        name: 'Inbox tools',
        package: 'mcp',
        requires: ['mcp'],
    },
    // A sub-extension whose main is not published is a main row.
    { key: 'orphan', name: 'Orphan', package: 'gone', requires: ['gone'] },
];

test('a sub-extension is indented under its main', () => {
    const rows = matrixRows(list);
    assert.deepEqual(
        rows.map((r) => [r.key, r.depth]),
        [
            ['mcp', 0],
            ['mcp-campaigns', 1],
            ['mcp-inbox', 1],
            ['orphan', 0],
            ['public-api', 0],
            ['webhooks', 0],
        ],
    );
});

test('included is disabled for a sub-extension whose main is hidden', () => {
    const rows = matrixRows(list);
    const sub = rows.find((r) => r.key === 'mcp-inbox')!;
    const main = rows.find((r) => r.key === 'mcp')!;
    const cells: Record<string, Cell> = {
        mcp: 'hidden',
        'mcp-inbox': 'purchasable',
    };
    assert.equal(includedDisabled(sub, cells), true);
    assert.equal(includedDisabled(main, cells), false);
    assert.equal(
        includedDisabled(sub, { ...cells, mcp: 'purchasable' }),
        false,
    );
});

test('hiding a main moves its included subs to purchasable', () => {
    const rows = matrixRows(list);
    const next = setCell(
        { mcp: 'included', 'mcp-inbox': 'included', 'mcp-campaigns': 'hidden' },
        rows,
        'mcp',
        'hidden',
    );
    assert.deepEqual(next, {
        mcp: 'hidden',
        'mcp-inbox': 'purchasable',
        'mcp-campaigns': 'hidden',
    });
});

test('only changed cells are patched; grace is summed', () => {
    assert.deepEqual(
        matrixPatch(
            { mcp: 'included', webhooks: 'hidden' },
            { mcp: 'purchasable', webhooks: 'hidden' },
        ),
        { mcp: 'purchasable' },
    );
    assert.deepEqual(
        graceTotals([
            { granted: 2, applied_now: 1 },
            { granted: 3, applied_now: 0 },
        ]),
        { granted: 5, appliedNow: 1 },
    );
});
