import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    DEFAULT_HOURS,
    hoursValid,
    parseHours,
    setTime,
    toggleDay,
} from './hours.ts';

test('a new working-hours condition is valid and closed on Sunday', () => {
    assert.equal(hoursValid(DEFAULT_HOURS), true);
    assert.equal(parseHours(DEFAULT_HOURS).sun, undefined);
    assert.deepEqual(parseHours(DEFAULT_HOURS).mon, [
        { start: '09:00', end: '18:00' },
    ]);
});

test('days open and close, times change', () => {
    let v = toggleDay('', 'sat', true);
    assert.deepEqual(parseHours(v), {
        sat: [{ start: '09:00', end: '18:00' }],
    });
    v = setTime(v, 'sat', 0, 'end', '24:00');
    assert.deepEqual(parseHours(v).sat, [{ start: '09:00', end: '24:00' }]);
    assert.equal(hoursValid(v), true);
    assert.equal(hoursValid(toggleDay(v, 'sat', false)), false);
});

test('hours the server would refuse are found', () => {
    assert.equal(hoursValid(undefined), false);
    assert.equal(hoursValid('nonsense'), false);
    assert.equal(
        hoursValid(setTime(DEFAULT_HOURS, 'mon', 0, 'end', '08:00')),
        false,
    );
    assert.equal(
        hoursValid(setTime(DEFAULT_HOURS, 'mon', 0, 'start', '')),
        false,
    );
});
