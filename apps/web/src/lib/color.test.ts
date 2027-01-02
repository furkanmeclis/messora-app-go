import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contrast, hexToHsv, hsvToHex, inkOf, parseHex } from './color.ts';
import { READY_COLORS } from './assistant-look.ts';

test('a hex code is read in the forms people write', () => {
    assert.equal(parseHex(' #0F766E '), '#0f766e');
    assert.equal(parseHex('abc'), '#aabbcc');
    for (const no of ['', '#12', '#1234567', 'red', '#ggg'])
        assert.equal(parseHex(no), null);
});

test('hex and HSV lead back to each other', () => {
    for (const hex of ['#0f766e', '#000000', '#ffffff', '#c2410c', '#7c3aed'])
        assert.equal(hsvToHex(hexToHsv(hex)), hex);
    assert.equal(Math.round(hexToHsv('#00ff00').h), 120);
});

test('an icon can be read on its tile in both themes', () => {
    const hard = ['#ffff00', '#ffffff', '#000000', '#fde68a', '#1e1b4b'];
    for (const hex of [...READY_COLORS, ...hard]) {
        assert.ok(contrast(inkOf(hex, 'light'), '#ffffff') >= 4, hex);
        assert.ok(contrast(inkOf(hex, 'dark'), '#17181d') >= 4, hex);
    }
    assert.equal(inkOf('#0f766e', 'light'), '#0f766e');
    assert.notEqual(inkOf('#fde68a', 'light'), '#fde68a');
});
