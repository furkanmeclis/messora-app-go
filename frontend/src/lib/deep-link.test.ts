import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageOf, takeDeepLink } from './deep-link.ts';

const ID = '0b6f8a52-4c1e-4f7a-9d1e-2a3b4c5d6e7f';

test('takeDeepLink reads and drops ?id=', () => {
    assert.equal(takeDeepLink('http://x.test/templates'), null);
    assert.equal(takeDeepLink('http://x.test/templates?status=APPROVED'), null);
    assert.deepEqual(
        takeDeepLink(`http://x.test/templates?status=APPROVED&id=${ID}`),
        { id: ID, url: 'http://x.test/templates?status=APPROVED' },
    );
    assert.deepEqual(
        takeDeepLink(`http://x.test/settings/team?id=${ID.toUpperCase()}`),
        { id: ID, url: 'http://x.test/settings/team' },
    );
});

test('takeDeepLink reports a malformed id as null, still dropping it', () => {
    for (const bad of ['', 'nope', `${ID}x`, '1 OR 1=1', `${ID.slice(1)}`]) {
        const got = takeDeepLink(
            `http://x.test/settings/webhooks?id=${encodeURIComponent(bad)}`,
        );
        assert.deepEqual(got, {
            id: null,
            url: 'http://x.test/settings/webhooks',
        });
    }
});

test('pageOf finds the page of a row', () => {
    assert.equal(pageOf(0, 25), 1);
    assert.equal(pageOf(24, 25), 1);
    assert.equal(pageOf(25, 25), 2);
    assert.equal(pageOf(-1, 25), 1);
    assert.equal(pageOf(3, 0), 1);
});
