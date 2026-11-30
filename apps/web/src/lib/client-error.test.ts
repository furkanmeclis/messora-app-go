import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isNetworkNoise } from './client-error.ts';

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
