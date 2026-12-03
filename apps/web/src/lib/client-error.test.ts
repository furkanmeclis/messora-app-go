import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isNetworkNoise, isStaleBuild } from './client-error.ts';

test('dropped and aborted fetches are noise', () => {
    for (const m of [
        'Load failed',
        'Failed to fetch',
        'NetworkError when attempting to fetch resource.',
    ]) {
        assert.equal(isNetworkNoise(new TypeError(m)), true, m);
    }
    const abort = new Error('The operation was aborted.');
    abort.name = 'AbortError';
    assert.equal(isNetworkNoise(abort), true);
});

test('real errors are still reported', () => {
    assert.equal(isNetworkNoise(new TypeError('x is not a function')), false);
    assert.equal(isNetworkNoise(new Error('Load failed')), false);
    assert.equal(isNetworkNoise('Load failed'), false);
});

test('a tab of an earlier version is recognised', () => {
    const named = (name: string) =>
        Object.assign(new Error('Server Action "ab" was not found'), { name });
    assert.equal(isStaleBuild(named('UnrecognizedActionError')), true);
    assert.equal(isStaleBuild(named('ChunkLoadError')), true);
    for (const m of [
        'Failed to load chunk /_next/static/chunks/a.js from module 1',
        'Failed to fetch dynamically imported module: https://x/a.js',
        'Importing a module script failed.',
    ]) {
        assert.equal(isStaleBuild(new TypeError(m)), true, m);
    }
    assert.equal(isStaleBuild(new TypeError('Failed to fetch')), false);
    assert.equal(isStaleBuild(new Error('x is not a function')), false);
    assert.equal(isStaleBuild('ChunkLoadError'), false);
});
