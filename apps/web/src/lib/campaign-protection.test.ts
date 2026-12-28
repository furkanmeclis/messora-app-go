import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    fillTimeline,
    protectionRule,
    ruleMessage,
    stopSeverity,
} from './campaign-protection.ts';

test('only messages Meta put off are a mild stop', () => {
    assert.equal(stopSeverity({ rule: 'deferred_rate' }), 'warning');
    assert.equal(stopSeverity({ rule: 'ecosystem_rate' }), 'warning');
    for (const rule of ['error_131048', 'opt_out_rate', 'number_quality'])
        assert.equal(stopSeverity({ rule }), 'danger');
    // Not known (yet): ask before going on.
    assert.equal(stopSeverity(undefined), 'danger');
    assert.equal(stopSeverity({ rule: 'something_new' }), 'danger');
});

test('the sentence fits what was counted', () => {
    assert.equal(
        ruleMessage({ rule: 'opt_out_rate', scope: 'window' }),
        'opt_out_rate',
    );
    assert.equal(
        ruleMessage({ rule: 'opt_out_rate', scope: 'campaign' }),
        'opt_out_rate_all',
    );
    assert.equal(ruleMessage({ rule: 'number_quality' }), 'number_quality');
    assert.equal(
        ruleMessage({ rule: 'template_quality', from: 'GREEN' }),
        'template_quality_fell',
    );
    assert.equal(ruleMessage({ rule: 'something_new' }), null);
    assert.equal(protectionRule({}), null);
});

test('quiet hours are bars of zero', () => {
    const p = (at: string, n: number) => ({ at, n });
    assert.deepEqual(
        fillTimeline(
            [p('2026-12-01T09:00:00Z', 5), p('2026-12-01T12:00:00Z', 1)],
            'hour',
            { n: 0 },
        ).map((x) => x.n),
        [5, 0, 0, 1],
    );
    const far = [p('2026-01-01T09:00:00Z', 5), p('2026-12-01T12:00:00Z', 1)];
    assert.equal(fillTimeline(far, 'hour', { n: 0 }).length, 2);
});
