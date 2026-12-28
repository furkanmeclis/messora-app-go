import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Translate } from '../i18n/translate.ts';
import { isNotice, unsupportedText } from './unsupported.ts';

const t: Translate = (key) => key;

test('a kind has its own text, an unknown or missing one the general text', () => {
    assert.equal(unsupportedText(t, 'revoke'), 'inbox.unsupported.revoke');
    assert.equal(
        unsupportedText(t, 'poll_creation'),
        'inbox.unsupported.poll_creation',
    );
    for (const kind of ['something_new', 'revokeHint', '', null, undefined])
        assert.equal(unsupportedText(t, kind), 'inbox.unsupported.other');
});

test('a deletion is an event, a poll is a message', () => {
    const m = (unsupported_kind?: string | null, type = 'unsupported') => ({
        type,
        unsupported_kind,
    });
    assert.ok(isNotice(m('revoke')));
    assert.ok(isNotice(m('edit')));
    for (const kind of ['poll_creation', 'gif', 'something_new', null])
        assert.ok(!isNotice(m(kind)));
    assert.ok(!isNotice(m('revoke', 'text')));
});
