import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    alreadyOpen,
    arrived,
    NOTHING,
    toastTop,
    toneOf,
    TOP,
    without,
} from './live-toasts.ts';
import type { NotificationItem } from './notifications.ts';

const item = (id: string, kind = 'conversation.message'): NotificationItem => ({
    id,
    kind,
    category: 'inbox',
    title: id,
    body: '',
    link: `/inbox?status=all&c=${id}`,
    count: 1,
    read: false,
    updated_at: '2026-01-01T10:00:00Z',
});
const ids = (l: NotificationItem[]) => l.map((n) => n.id);

test('messages gather in one toast, everything else in another', () => {
    let s = arrived(NOTHING, [item('a')]);
    assert.deepEqual(ids(s.messages), ['a']);
    assert.deepEqual(s.others, []);
    s = arrived(s, [item('c'), item('b'), item('t', 'template.rejected')]);
    assert.deepEqual(ids(s.messages), ['c', 'b', 'a']);
    assert.deepEqual(ids(s.others), ['t']);
});

test('the same notification again moves up and counts once', () => {
    const s = arrived(arrived(NOTHING, [item('b'), item('a')]), [item('a')]);
    assert.deepEqual(ids(s.messages), ['a', 'b']);
});

test('what was read elsewhere leaves, the other toast stays as it is', () => {
    const s = arrived(NOTHING, [
        item('a'),
        item('b'),
        item('t', 'campaign.finished'),
    ]);
    const left = without(s, 'a');
    assert.deepEqual(ids(left.messages), ['b']);
    assert.equal(left.others, s.others);
    assert.deepEqual(without(s, null), NOTHING);
});

test('no toast for the conversation on the screen', () => {
    const at = { pathname: '/inbox', search: '?c=a&status=open' };
    assert.equal(alreadyOpen('/inbox?status=all&c=a', at), true);
    assert.equal(alreadyOpen('/inbox?status=all&c=b', at), false);
    assert.equal(alreadyOpen('/inbox', { ...at, search: '' }), false);
    assert.equal(
        alreadyOpen('/inbox?c=a', { pathname: '/contacts', search: '?c=a' }),
        false,
    );
    assert.equal(alreadyOpen('/templates/a', at), false);
});

test('colours follow what happened', () => {
    assert.equal(toneOf('channel.disconnected'), 'danger');
    assert.equal(toneOf('billing.payment_failed'), 'danger');
    assert.equal(toneOf('template.paused'), 'warning');
    assert.equal(toneOf('campaign.finished'), 'success');
    assert.equal(toneOf('conversation.message'), 'default');
});

test('toasts start under the heading in view', () => {
    assert.equal(toastTop([], 900), TOP);
    assert.equal(toastTop([140, 200], 900), 208);
    // Scrolled away, or so low that toasts would sit in the middle.
    assert.equal(toastTop([-40, 500], 900), TOP);
});
