import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    dayLabels,
    isOvernight,
    quietStatus,
    slotsWith,
    sortDays,
    TIME_SLOTS,
} from './quiet-hours.ts';

test('quiet hours: slots, days and overnight windows', () => {
    assert.equal(TIME_SLOTS.length, 48);
    assert.equal(TIME_SLOTS[0], '00:00');
    assert.equal(TIME_SLOTS[47], '23:30');
    assert.equal(slotsWith('22:00'), TIME_SLOTS);
    assert.ok(slotsWith('22:15').includes('22:15'));
    assert.deepEqual(sortDays(['sun', 'mon', 'fri', 'mon']), [
        'mon',
        'fri',
        'sun',
    ]);
    assert.equal(dayLabels('en').mon, 'Mon');
    assert.equal(dayLabels('en').sun, 'Sun');
    assert.equal(dayLabels('tr').mon, 'Pzt');
    assert.ok(isOvernight('22:00', '08:00'));
    assert.ok(!isOvernight('12:00', '14:00'));
});

test('quiet hours: the status line is in the workspace time zone', () => {
    const base = { time_zone: 'Europe/Istanbul', active: false };
    assert.deepEqual(quietStatus({ ...base, enabled: false }, 'en'), {
        kind: 'off',
    });
    assert.deepEqual(quietStatus({ ...base, enabled: true }, 'en'), {
        kind: 'none',
    });
    const window = {
        start: '2026-12-04T19:00:00Z',
        end: '2026-12-05T05:00:00Z',
    };
    const next = quietStatus(
        { ...base, enabled: true, next_window: window },
        'en',
    );
    assert.equal(next.kind, 'next');
    assert.ok(next.kind === 'next' && next.start.includes('22:00'));
    assert.ok(next.kind === 'next' && next.end.includes('08:00'));
    const active = quietStatus(
        { ...base, enabled: true, active: true, next_window: window },
        'tr',
    );
    assert.ok(active.kind === 'active' && active.end.includes('08:00'));
    // An unknown zone still formats (in the viewer's zone).
    const odd = quietStatus(
        {
            enabled: true,
            active: true,
            time_zone: 'Nope/Zone',
            next_window: window,
        },
        'en',
    );
    assert.equal(odd.kind, 'active');
});
