import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allowsAdImages, allowsRemoteImages } from './remote-images.ts';

test('template preview pages allow remote https images', () => {
    for (const p of [
        '/templates',
        '/templates/new',
        '/campaigns/abc',
        '/inbox',
    ]) {
        assert.equal(allowsRemoteImages(p), true, p);
    }
});

test('other pages keep images to the own origin', () => {
    for (const p of ['/support', '/templatesx', '/', '/settings']) {
        assert.equal(allowsRemoteImages(p), false, p);
    }
});

test('contact pages (not the list) may show Meta ad thumbnails', () => {
    assert.equal(allowsAdImages('/contacts/abc'), true);
    assert.equal(allowsAdImages('/contacts'), false);
    assert.equal(allowsAdImages('/settings'), false);
    assert.equal(allowsRemoteImages('/contacts/abc'), false);
});
