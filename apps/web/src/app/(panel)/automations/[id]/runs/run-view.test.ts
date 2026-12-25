import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deliveryOf, outcomeOf, readable } from './run-view.ts';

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

test('a message is where WhatsApp last reported it', () => {
    for (const s of ['sent', 'delivered', 'read', 'unknown'] as const)
        assert.equal(deliveryOf(s), s);
    for (const s of ['failed', 'skipped', 'cancelled'])
        assert.equal(deliveryOf(s), 'undelivered');
    for (const s of ['pending', 'sending', 'held', 'deferred'])
        assert.equal(deliveryOf(s), 'onTheWay');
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
