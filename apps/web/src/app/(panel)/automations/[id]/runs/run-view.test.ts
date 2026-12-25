import assert from 'node:assert/strict';
import { test } from 'node:test';
import { outcomeOf, readable } from './run-view.ts';

const wait = { outcome: 'waiting' } as const;
const ok = { outcome: 'ok' } as const;

test('a wait is over once the run went on or ended', () => {
    assert.equal(outcomeOf([wait], 0, 'waiting'), 'waiting');
    assert.equal(outcomeOf([wait, ok], 0, 'completed'), 'waited');
    assert.equal(outcomeOf([wait, ok, wait], 0, 'waiting'), 'waited');
    assert.equal(outcomeOf([wait], 0, 'running'), 'waited');
    assert.equal(outcomeOf([wait], 0, 'completed'), 'waited');
    assert.equal(outcomeOf([ok, wait], 1, 'cancelled'), 'stopped');
    assert.equal(outcomeOf([ok, wait], 0, 'cancelled'), 'ok');
});

test('a retry is over once the step ran again', () => {
    const retry = { outcome: 'retrying' } as const;
    assert.equal(outcomeOf([retry], 0, 'waiting'), 'retrying');
    assert.equal(outcomeOf([retry, ok], 0, 'completed'), 'retried');
});

test('ids and internals of the log are not shown', () => {
    assert.deepEqual(
        readable({
            message_id: 'x',
            handoff_id: 'y',
            deduplicated: true,
            kept: [],
            tag: 'vip',
            status: 200,
        }),
        [
            ['tag', 'vip'],
            ['status', 200],
        ],
    );
    assert.deepEqual(readable(undefined), []);
});
