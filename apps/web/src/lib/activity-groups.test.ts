import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupActivity } from './activity-groups.ts';

const items = (kinds: string[]) =>
    kinds.map((kind, i) => ({ id: String(i), kind }));
const shape = (kinds: string[]) =>
    groupActivity(items(kinds)).map((e) =>
        e.kind === 'sent' ? e.items.length : e.item.kind,
    );

test('neighbouring sent messages fold, other events split them', () => {
    assert.deepEqual(
        shape([
            'message_sent',
            'message_sent',
            'message_sent',
            'assignee_changed',
            'message_sent',
            'message_failed',
            'message_sent',
            'message_sent',
        ]),
        [3, 'assignee_changed', 'message_sent', 'message_failed', 2],
    );
});

test('nothing to fold', () => {
    assert.deepEqual(shape([]), []);
    assert.deepEqual(shape(['closed', 'reopened']), ['closed', 'reopened']);
});
