import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookup } from './translate.ts';
import type { Messages } from './messages/en';

const dict = {
    wizard: { start: 'Başla' },
    notifications: {
        kinds: {
            'note.mention': 'Bir notta benden bahsedilir',
            'plan.limit_reached': 'Bir plan sınırına ulaşılır',
        },
    },
} as unknown as Messages;

test('keys whose last name has dots (notification kinds) are found', () => {
    assert.equal(
        lookup(dict, 'notifications.kinds.note.mention'),
        'Bir notta benden bahsedilir',
    );
    assert.equal(
        lookup(dict, 'notifications.kinds.plan.limit_reached'),
        'Bir plan sınırına ulaşılır',
    );
});

test('ordinary keys and missing keys', () => {
    assert.equal(lookup(dict, 'wizard.start'), 'Başla');
    assert.equal(lookup(dict, 'wizard.nope.start'), undefined);
    assert.equal(lookup(dict, 'notifications.kinds.unknown.kind'), undefined);
});
