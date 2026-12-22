import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    graceTotals,
    includedDisabled,
    matrixExtensions,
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

test('hiding moves included free dependents to hidden, priced ones to purchasable', () => {
    const rows = matrixRows([
        { key: 'ai-agents', name: 'AI agents', requires: [] },
        {
            key: 'pack-free',
            name: 'Free pack',
            requires: ['ai-agents'],
            free: true,
        },
        { key: 'pack-paid', name: 'Paid pack', requires: ['ai-agents'] },
        {
            key: 'pack-free-off',
            name: 'Free pack (purchasable)',
            requires: ['ai-agents'],
            free: true,
        },
        // A free pack that requires the free pack: hidden with it.
        {
            key: 'pack-chain',
            name: 'Chained pack',
            requires: ['pack-free'],
            free: true,
        },
    ]);
    const next = setCell(
        {
            'ai-agents': 'included',
            'pack-free': 'included',
            'pack-paid': 'included',
            'pack-free-off': 'purchasable',
            'pack-chain': 'included',
        },
        rows,
        'ai-agents',
        'hidden',
    );
    assert.deepEqual(next, {
        'ai-agents': 'hidden',
        'pack-free': 'hidden',
        'pack-paid': 'purchasable',
        'pack-free-off': 'purchasable',
        'pack-chain': 'hidden',
    });
});

test('rows are only the extensions with a cell in the plan matrix', () => {
    const list = matrixExtensions(
        [
            {
                key: 'mcp',
                name: 'MCP',
                requires: [],
                pricing: { model: 'subscription' },
            },
            {
                key: 'mcp-inbox',
                name: 'Inbox tools',
                package: 'mcp',
                requires: ['mcp'],
                pricing: { model: 'free' },
            },
            // A draft: no live manifest, so no cell in the matrix GET.
            {
                key: 'draft',
                name: 'Draft',
                requires: [],
                pricing: { model: 'free' },
            },
        ],
        { mcp: 'included', 'mcp-inbox': 'included', gone: 'hidden' },
    );
    assert.deepEqual(list, [
        {
            key: 'mcp',
            name: 'MCP',
            package: undefined,
            requires: [],
            free: false,
        },
        {
            key: 'mcp-inbox',
            name: 'Inbox tools',
            package: 'mcp',
            requires: ['mcp'],
            free: true,
        },
    ]);
    assert.deepEqual(
        matrixRows(list).map((r) => [r.key, r.depth, r.free]),
        [
            ['mcp', 0, false],
            ['mcp-inbox', 1, true],
        ],
    );
});
