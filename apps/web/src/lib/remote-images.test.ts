import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allowsRemoteImages } from './remote-images.ts';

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
    for (const p of [
        '/support',
        '/templatesx',
        '/',
        '/settings',
        '/contacts/1',
    ]) {
        assert.equal(allowsRemoteImages(p), false, p);
    }
});
