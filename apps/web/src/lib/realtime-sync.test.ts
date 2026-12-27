import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    ChannelPositions,
    EventDeduper,
    MAX_SYNC_GAP_MS,
    SYNC_MARGIN_MS,
    isInboxChannel,
    isHintChannel,
    isSyncable,
    RESYNCED,
    SUPPORT_CHANNEL,
    ticketChanged,
    planCatchUp,
    planResync,
    sameWorkspace,
} from './realtime-sync.ts';

test('deduper drops copies of an event and forgets the oldest IDs', () => {
    const d = new EventDeduper(3);
    assert.equal(d.seen('a'), false);
    assert.equal(d.seen('a'), true, 'second copy of a');
    assert.equal(d.seen('b'), false);
    assert.equal(d.seen('c'), false);
    assert.equal(d.seen('a'), true, 'a refreshed, now newest');
    assert.equal(d.seen('d'), false); // evicts b, the oldest
    assert.equal(d.size, 3);
    assert.equal(d.seen('b'), false, 'b was forgotten');
    assert.equal(d.seen('a'), true, 'a survived');
});

test('deduper never drops events without an ID', () => {
    const d = new EventDeduper();
    assert.equal(d.seen(undefined), false);
    assert.equal(d.seen(undefined), false);
    assert.equal(d.seen(''), false);
    assert.equal(d.seen(42), false);
    assert.equal(d.size, 0);
});

test('channel positions keep the newest moment and the last offset', () => {
    const p = new ChannelPositions();
    assert.equal(p.get('inbox:all'), undefined);
    p.mark('inbox:all', 1000, { offset: 5, epoch: 'e1' });
    p.mark('inbox:all', 900); // late, older: does not move back
    assert.deepEqual(p.get('inbox:all'), { offset: 5, epoch: 'e1', at: 1000 });
    p.mark('inbox:all', 2000, { offset: BigInt(7) });
    assert.deepEqual(p.get('inbox:all'), { offset: 7, epoch: 'e1', at: 2000 });
    p.mark('campaign:all', 10, { epoch: 'x' });
    assert.equal(p.get('campaign:all')?.epoch, 'x');
    assert.equal(p.get('inbox:all')?.epoch, 'e1');
});

test('resync plan: sync a short gap, reload a long or unknown one', () => {
    const now = Date.parse('2026-11-25T12:00:00Z');
    assert.deepEqual(planResync(undefined, now), { kind: 'reload' });
    assert.deepEqual(planResync({ at: now - MAX_SYNC_GAP_MS - 1 }, now), {
        kind: 'reload',
    });
    const at = now - 5 * 60 * 1000;
    assert.deepEqual(planResync({ at }, now), {
        kind: 'sync',
        since: new Date(at - SYNC_MARGIN_MS).toISOString(),
    });
});

test('inbox channels', () => {
    assert.ok(isInboxChannel('inbox:all'));
    assert.ok(isInboxChannel('inbox:unassigned'));
    assert.ok(isInboxChannel('personal:#0193a6c4-7f2e-7b3c-9d1e-4a5b6c7d8e9f'));
    assert.ok(!isInboxChannel('campaign:all'));
    assert.ok(!isInboxChannel('system:notifications'));
});

test('catch-up after the first subscription covers the render gap', () => {
    const now = Date.UTC(2026, 10, 29, 12, 0, 0);
    const rendered = now - 5_000;
    assert.deepEqual(planCatchUp(rendered, now), {
        kind: 'sync',
        since: new Date(rendered - SYNC_MARGIN_MS).toISOString(),
    });
    assert.deepEqual(planCatchUp(now - MAX_SYNC_GAP_MS - 1, now), {
        kind: 'reload',
    });
    assert.deepEqual(planCatchUp(Number.NaN, now), { kind: 'reload' });
});

test('a token of another workspace is not the same workspace', () => {
    assert.equal(sameWorkspace('', 'tenant:a:'), true, 'first token');
    assert.equal(sameWorkspace('tenant:a:', 'tenant:a:'), true);
    assert.equal(sameWorkspace('tenant:a:', 'tenant:b:'), false);
});

test('support tickets: hints only, a page reads its own ticket again', () => {
    assert.equal(isSyncable(SUPPORT_CHANNEL), false);
    assert.equal(isHintChannel(SUPPORT_CHANNEL), true);
    assert.equal(isHintChannel('inbox:all'), false);
    const e = { type: 'support.ticket.updated', ticket_id: 'a' };
    // A list or a badge follows every ticket, a ticket's page its own.
    assert.ok(ticketChanged(SUPPORT_CHANNEL, e));
    assert.ok(ticketChanged(SUPPORT_CHANNEL, e, 'a'));
    assert.ok(!ticketChanged(SUPPORT_CHANNEL, e, 'b'));
    // After a gap every page reads again.
    assert.ok(ticketChanged(SUPPORT_CHANNEL, { type: RESYNCED }, 'b'));
    assert.ok(!ticketChanged('inbox:all', { type: RESYNCED }));
    assert.ok(!ticketChanged(SUPPORT_CHANNEL, { type: 'other' }));
});

test('system channels are not re-synced; forgotten channels start over', () => {
    assert.equal(isSyncable('system:ops'), false);
    assert.equal(isSyncable('user:1'), true);
    assert.equal(isSyncable('inbox:all'), true);
    const p = new ChannelPositions();
    p.mark('conversation:1', 10, { offset: 3 });
    p.forget('conversation:1');
    assert.equal(p.get('conversation:1'), undefined);
});
