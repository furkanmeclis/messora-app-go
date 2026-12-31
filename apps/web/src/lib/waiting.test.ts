import assert from 'node:assert/strict';
import { test } from 'node:test';
import { waited, windowLeft } from './waiting.ts';

test('a wait is said in the unit that is enough', () => {
    const now = Date.parse('2026-12-24T12:00:00Z');
    const at = (iso: string) => waited(iso, now);
    assert.deepEqual(at('2026-12-24T11:59:50Z'), { unit: 'minutes', count: 1 });
    assert.deepEqual(at('2026-12-24T11:18:00Z'), {
        unit: 'minutes',
        count: 42,
    });
    assert.deepEqual(at('2026-12-23T11:00:00Z'), { unit: 'hours', count: 25 });
    assert.deepEqual(at('2026-12-21T11:00:00Z'), { unit: 'days', count: 3 });
});

test('what is left of the 24-hour window', () => {
    const now = Date.parse('2026-12-01T12:00:00Z');
    const c = (at: string, open = true) => ({
        window_open: open,
        window_expires_at: at,
    });
    assert.deepEqual(windowLeft(c('2026-12-01T14:10:00Z'), now), {
        unit: 'hours',
        count: 2,
    });
    assert.deepEqual(windowLeft(c('2026-12-01T12:45:00Z'), now), {
        unit: 'minutes',
        count: 45,
    });
    assert.equal(windowLeft(c('2026-12-01T11:00:00Z'), now), null);
    assert.equal(windowLeft(c('2026-12-01T14:00:00Z', false), now), null);
    assert.equal(windowLeft({}, now), null);
});
