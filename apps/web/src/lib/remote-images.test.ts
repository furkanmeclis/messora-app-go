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
    const id = '0198a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
    assert.equal(allowsAdImages(`/contacts/${id}`), true);
    assert.equal(allowsAdImages('/contacts/segments'), false);
    assert.equal(allowsAdImages('/contacts/import'), false);
    assert.equal(allowsAdImages('/contacts'), false);
    assert.equal(allowsAdImages('/settings'), false);
    assert.equal(allowsRemoteImages(`/contacts/${id}`), false);
});
