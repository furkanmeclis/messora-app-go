import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeNext } from './safe-next.ts';

test('a path on this host is kept', () => {
    assert.equal(
        safeNext('/oauth/authorize?client_id=x&state=y'),
        '/oauth/authorize?client_id=x&state=y',
    );
    assert.equal(safeNext('/errors'), '/errors');
});

test('anything that could leave the host becomes the home page', () => {
    for (const raw of [
        null,
        undefined,
        '',
        'https://evil.test/',
        '//evil.test/',
        '/\\evil.test/',
        'javascript:alert(1)',
        '/\nfoo',
        '/' + 'a'.repeat(4001),
    ])
        assert.equal(safeNext(raw), '/', String(raw));
});
