import assert from 'node:assert/strict';
import { test } from 'node:test';
import { waited } from './waiting.ts';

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
