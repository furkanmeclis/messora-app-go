import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeNext, withNext } from './safe-next.ts';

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

test('a sign-in page keeps a safe next and drops the rest', () => {
    assert.equal(withNext('/login', '/'), '/login');
    assert.equal(
        withNext('/login', '/oauth/authorize?client_id=a&state=b'),
        '/login?next=%2Foauth%2Fauthorize%3Fclient_id%3Da%26state%3Db',
    );
    assert.equal(withNext('/logout', '//evil.test'), '/logout');
});
