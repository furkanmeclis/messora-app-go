import { test } from 'node:test';
import assert from 'node:assert/strict';
import { campaignDuration, jobsOfShare } from './fair-use.ts';

test('a share of the example server, rounded up like the worker', () => {
    assert.equal(jobsOfShare(0.5), 10);
    assert.equal(jobsOfShare(0.55), 11);
    assert.equal(jobsOfShare(0.51), 11);
    assert.equal(jobsOfShare(1), 20);
    assert.equal(jobsOfShare(0.01), 1);
});

test('how long a campaign to 10,000 people takes', () => {
    assert.deepEqual(campaignDuration(200), { unit: 'seconds', n: 50 });
    assert.deepEqual(campaignDuration(80), { unit: 'minutes', n: 3 });
    assert.deepEqual(campaignDuration(1), { unit: 'hours', n: 3 });
    assert.equal(campaignDuration(0), null);
});
