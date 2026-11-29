import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    badge,
    groupByDay,
    safeLink,
    shouldToast,
    vapidKeyBytes,
} from './notifications.ts';

test('notifications are grouped by local day', () => {
    const now = new Date(2026, 10, 29, 15, 0);
    const at = (d: number, h: number) =>
        new Date(2026, 10, d, h, 0).toISOString();
    const groups = groupByDay(
        [
            { id: 'a', updated_at: at(29, 14) },
            { id: 'b', updated_at: at(29, 0) },
            { id: 'c', updated_at: at(28, 23) },
            { id: 'd', updated_at: at(20, 9) },
        ],
        now,
    );
    assert.deepEqual(
        groups.map((g) => [g.group, g.items.map((i) => i.id)]),
        [
            ['today', ['a', 'b']],
            ['yesterday', ['c']],
            ['earlier', ['d']],
        ],
    );
    assert.deepEqual(groupByDay([], now), []);
});

test('badge text', () => {
    assert.equal(badge(0), '');
    assert.equal(badge(-1), '');
    assert.equal(badge(Number.NaN), '');
    assert.equal(badge(7), '7');
    assert.equal(badge(100), '99+');
});

test('only panel paths are opened', () => {
    assert.equal(safeLink('/inbox?c=1'), '/inbox?c=1');
    assert.equal(safeLink('//evil.example'), '/notifications');
    assert.equal(safeLink('https://evil.example'), '/notifications');
    assert.equal(safeLink(''), '/notifications');
});

test('toasts only for live, new notifications', () => {
    assert.equal(shouldToast({ type: 'notification.created' }), true);
    assert.equal(
        shouldToast({ type: 'notification.created', synced: true }),
        false,
    );
    assert.equal(
        shouldToast({ type: 'notification.created', coalesced: true }),
        false,
    );
    assert.equal(shouldToast({ type: 'notification.read' }), false);
});

test('VAPID keys decode from base64url', () => {
    const bytes = vapidKeyBytes(
        'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
    );
    assert.equal(bytes.length, 65);
    assert.equal(bytes[0], 4);
});
