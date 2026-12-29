import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromDigest, rateLimitDigest, retryDelay } from './rate-limit.ts';

test('only a refused request says how long to wait', () => {
    for (let i = 0; i < 50; i++) {
        const ms = retryDelay({ status: 429, retryAfter: 4 })!;
        assert.ok(ms >= 4000 && ms <= 6000, String(ms));
    }
    assert.ok(retryDelay({ status: 429 })! >= 2000);
    assert.ok(retryDelay({ status: 429, retryAfter: 86_400 })! <= 90_000);
    assert.equal(retryDelay({ status: 503, retryAfter: 4 }), undefined);
    assert.equal(retryDelay(new Error('no')), undefined);
    assert.equal(retryDelay(undefined), undefined);
});

test('the wait survives the way to the browser as a digest', () => {
    const e = fromDigest(rateLimitDigest(2.2, 'abc'));
    assert.deepEqual(e, { status: 429, retryAfter: 3 });
    assert.equal(fromDigest(rateLimitDigest(undefined, 'abc'))?.retryAfter, 2);
    assert.equal(fromDigest('1234567'), undefined);
    assert.equal(fromDigest(undefined), undefined);
});
