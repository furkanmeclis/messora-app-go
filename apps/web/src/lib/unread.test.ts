import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    changesUnread,
    EVERY,
    EVERY_HIDDEN,
    readIn,
    SOON,
    titleWithCount,
} from './unread.ts';

test('the title shows the count once', () => {
    assert.equal(titleWithCount('Şablonlar', '3'), '(3) Şablonlar');
    assert.equal(titleWithCount('(3) Şablonlar', '99+'), '(99+) Şablonlar');
    assert.equal(titleWithCount('(99+) Şablonlar', ''), 'Şablonlar');
    assert.equal(
        titleWithCount('(Taslak) Kampanya', '1'),
        '(1) (Taslak) Kampanya',
    );
});

test('the first event is read soon, a stream of them now and then', () => {
    assert.equal(readIn(100_000, 0, false), SOON);
    assert.equal(readIn(100_000, 99_000, false), EVERY - 1_000);
    assert.equal(readIn(100_000, 99_000, true), EVERY_HIDDEN - 1_000);
    const slow = { every: 5_000, everyHidden: 60_000 };
    assert.equal(readIn(100_000, 99_000, false, slow), 4_000);
    assert.equal(readIn(100_000, 99_000, true, slow), 59_000);
    assert.equal(readIn(100_000, 0, false, slow), SOON);
});

test('only changed conversations and gaps count', () => {
    assert.equal(changesUnread('conversation.updated', 'resynced'), true);
    assert.equal(changesUnread('resynced', 'resynced'), true);
    assert.equal(changesUnread('message.status', 'resynced'), false);
});
