import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
    colorAt,
    lastColors,
    LOOK_ICONS,
    READY_COLORS,
} from './assistant-look.ts';

test('the panel and the server have the same icons and colours', () => {
    const go = readFileSync(
        new URL(
            '../../../backend/internal/modules/assistant/look.go',
            import.meta.url,
        ),
        'utf8',
    );
    const icons = /var Icons = \[\]string\{([^}]*)\}/.exec(go)![1]!;
    assert.deepEqual(
        [...icons.matchAll(/"(\w+)"/g)].map((m) => m[1]),
        [...LOOK_ICONS],
    );
    const colors = /var Colors = [^{]*\{([^}]*)\}/.exec(go)![1]!;
    assert.deepEqual(
        [...colors.matchAll(/"(#\w+)"/g)].map((m) => m[1]),
        [...READY_COLORS],
    );
});

test('the last own colours are kept, newest first and once', () => {
    assert.deepEqual(lastColors(['#8a5a2b', '#334155'], '#BE123C'), [
        '#be123c',
        '#8a5a2b',
        '#334155',
    ]);
    assert.deepEqual(lastColors(['#8a5a2b', 'junk'], '#8A5A2B'), ['#8a5a2b']);
    assert.deepEqual(lastColors(['#8a5a2b'], READY_COLORS[3]), ['#8a5a2b']);
    assert.equal(
        lastColors(['#111111', '#222222', '#333333'], '#444444').length,
        3,
    );
});

test('neighbours in a list have different colours', () => {
    const eight = Array.from({ length: 8 }, (_, i) => colorAt(i));
    assert.equal(new Set(eight).size, 8);
    assert.equal(colorAt(8), colorAt(0));
});
