import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    canReact,
    ownReaction,
    reactionBadge,
    withOwnReaction,
    type MessageReaction,
} from './reactions.ts';
import type { InboxMessage } from './types.ts';

const at = '2026-12-01T10:00:00Z';
const customer: MessageReaction = {
    emoji: '👍',
    direction: 'inbound',
    by: { type: 'contact', name: 'Ayşe' },
    at,
};
const ours: MessageReaction = {
    emoji: '❤️',
    direction: 'outbound',
    by: { type: 'member', name: 'Mehmet', member_id: 'u1' },
    at,
};

test('withOwnReaction replaces, adds and removes only our side', () => {
    const me = { type: 'member' as const, name: 'Mehmet' };
    assert.deepEqual(
        withOwnReaction([customer, ours], '😂', me, at).map((r) => r.emoji),
        ['👍', '😂'],
    );
    assert.deepEqual(
        withOwnReaction([customer], '🙏', me, at).map((r) => r.direction),
        ['inbound', 'outbound'],
    );
    assert.deepEqual(withOwnReaction([customer, ours], '', me, at), [customer]);
    assert.deepEqual(withOwnReaction([], '', me, at), []);
});

test('ownReaction is the outbound emoji', () => {
    assert.equal(ownReaction([customer, ours]), '❤️');
    assert.equal(ownReaction([customer]), undefined);
});

test('reactionBadge shows distinct emojis and the count', () => {
    assert.equal(reactionBadge([]), null);
    assert.deepEqual(reactionBadge([customer]), { emojis: ['👍'], count: 1 });
    assert.deepEqual(reactionBadge([customer, ours]), {
        emojis: ['👍', '❤️'],
        count: 2,
    });
    assert.deepEqual(reactionBadge([customer, { ...ours, emoji: '👍' }]), {
        emojis: ['👍'],
        count: 2,
    });
});

test('canReact needs a sent message and an open window', () => {
    const m = {
        id: 'm1',
        direction: 'inbound',
        type: 'text',
        status: 'received',
        wamid: 'wamid.1',
    } as InboxMessage;
    assert.equal(canReact(m, true), true);
    assert.equal(canReact(m, false), false);
    assert.equal(canReact({ ...m, wamid: null }, true), false);
    assert.equal(canReact({ ...m, type: 'reaction' }, true), false);
    const out = { ...m, direction: 'outbound' } as InboxMessage;
    assert.equal(canReact({ ...out, status: 'delivered' }, true), true);
    assert.equal(canReact({ ...out, status: 'failed' }, true), false);
});
