import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Offer } from './extension-offer.ts';
import {
    dropInstalled,
    groupPackages,
    inOrder,
    missingFor,
    partName,
    rowModes,
    toggleRow,
    type PackageRow,
} from './market-package.ts';

const price = { usd: '5.00', currency: 'USD', monthly: '5.00' } as never;

const row = (
    key: string,
    state: Offer['state'],
    requires: string[] = [],
    o: { installed?: boolean; right?: Offer['right'] } = {},
): PackageRow => ({
    key,
    installed: o.installed ?? false,
    offer: { state, included_in: [], price, requires, right: o.right },
});

const entry = (key: string, pkg: string | null = null) => ({
    key,
    name: key,
    offer: { state: 'included' as const, package: pkg },
});

test('groupPackages lists a package once with its own parts', () => {
    const out = groupPackages([
        entry('ai-assistant', 'mcp'),
        entry('mcp-inbox', 'mcp'),
        entry('mcp'),
        entry('mcp-tickets', 'mcp'),
        entry('departments-sla', 'departments'),
    ]);
    assert.deepEqual(
        out.map((e) => [e.key, e.parts.map((p) => p.key)]),
        [
            // Its own product: a card of its own as well.
            ['ai-assistant', []],
            ['mcp', ['ai-assistant', 'mcp-inbox', 'mcp-tickets']],
            // Its package is not in the catalogue.
            ['departments-sla', []],
        ],
    );
});

test('partName leaves the package out of the name', () => {
    assert.equal(partName('MCP: iletiler', 'tr'), 'İletiler');
    assert.equal(
        partName('MCP : boîte de réception', 'fr'),
        'Boîte de réception',
    );
    assert.equal(partName('AI assistant', 'en'), 'AI assistant');
});

test('rowModes: included and owned parts install, sold ones are bought', () => {
    const m = rowModes([
        row('mcp', 'included', [], { installed: true }),
        row('mcp-a', 'included', ['mcp']),
        row('mcp-b', 'owned', ['mcp']),
        row('mcp-c', 'purchasable', ['mcp']),
        row('mcp-d', 'hidden', ['mcp']),
        // Installed, its right ended: it can be bought again.
        row('mcp-e', 'purchasable', ['mcp'], { installed: true }),
    ]);
    assert.deepEqual(
        [...m.values()],
        [null, 'install', 'install', 'buy', null, 'buy'],
    );
});

test('a part never installs without what it requires', () => {
    // The package itself still has to be bought.
    const sold = [row('mcp', 'purchasable'), row('mcp-a', 'included', ['mcp'])];
    assert.equal(rowModes(sold).get('mcp-a'), null);
    // Something outside the package is not installed.
    const outside = [
        row('mcp', 'included'),
        row('mcp-t', 'included', ['mcp', 'departments-tickets']),
    ];
    assert.equal(rowModes(outside).get('mcp-t'), null);
    assert.deepEqual(missingFor(outside[1]!, outside), ['departments-tickets']);
    const now = dropInstalled(outside, new Set(['departments-tickets']));
    assert.equal(rowModes(now).get('mcp-t'), 'install');
    assert.deepEqual(missingFor(now[1]!, now), []);
});

test('toggleRow brings the requirements along and takes dependents off', () => {
    const rows = [
        row('mcp', 'included'),
        row('mcp-a', 'included', ['mcp']),
        row('mcp-b', 'included', ['mcp-a']),
    ];
    const modes = rowModes(rows);
    const on = toggleRow(rows, modes, new Set(), 'mcp-b', true);
    assert.deepEqual([...on].sort(), ['mcp', 'mcp-a', 'mcp-b']);
    const off = toggleRow(rows, modes, on, 'mcp-a', false);
    assert.deepEqual([...off], ['mcp']);
    assert.equal(toggleRow(rows, modes, on, 'mcp', false).size, 0);
    // A row nothing can be done with never gets selected.
    assert.equal(
        toggleRow(rows, new Map([['mcp', null]]), new Set(), 'mcp', true).size,
        0,
    );
});

test('buying a part buys its lapsed package again', () => {
    const rows = dropInstalled(
        [
            row('mcp', 'purchasable', [], { installed: true }),
            row('mcp-a', 'purchasable', ['mcp']),
        ],
        new Set(['mcp']),
    );
    assert.deepEqual(
        [...toggleRow(rows, rowModes(rows), new Set(), 'mcp-a', true)].sort(),
        ['mcp', 'mcp-a'],
    );
});

test('inOrder puts requirements first', () => {
    const rows = [
        row('mcp-b', 'included', ['mcp-a']),
        row('mcp-a', 'included', ['mcp']),
        row('mcp', 'included'),
    ];
    assert.deepEqual(inOrder(rows, new Set(['mcp-b', 'mcp', 'mcp-a'])), [
        'mcp',
        'mcp-a',
        'mcp-b',
    ]);
    assert.deepEqual(inOrder(rows, new Set(['mcp-b', 'mcp'])), [
        'mcp',
        'mcp-b',
    ]);
});
