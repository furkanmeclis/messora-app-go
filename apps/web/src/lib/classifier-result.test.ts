import { test } from 'node:test';
import assert from 'node:assert/strict';
import { failureReason } from './classifier-result.ts';

test('every failed test names what to fix', () => {
    const http = (http_status: number | null) =>
        failureReason({ outcome: 'http_error', http_status, answer: null });
    assert.equal(http(null), 'connection');
    assert.equal(http(200), 'size');
    assert.equal(http(302), 'redirect');
    assert.equal(http(401), 'signature');
    assert.equal(http(403), 'signature');
    assert.equal(http(404), 'path');
    assert.equal(http(405), 'path');
    assert.equal(http(500), 'status');
    const of = (
        outcome: 'ok' | 'timeout' | 'invalid_json' | 'unknown_department',
        department = '',
    ) => failureReason({ outcome, http_status: 200, answer: { department } });
    assert.equal(of('ok', 'returns'), null);
    assert.equal(of('timeout'), 'timeout');
    assert.equal(of('invalid_json'), 'json');
    assert.equal(of('unknown_department', 'nope'), 'unknown');
    assert.equal(of('unknown_department'), 'empty');
});
