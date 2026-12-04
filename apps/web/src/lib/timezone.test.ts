import assert from 'node:assert/strict';
import { test } from 'node:test';

import { utcToZoned, zonedToUtc, zoneLabel } from './timezone.ts';

test('a wall-clock time is read in the named zone', () => {
    assert.equal(
        zonedToUtc('2026-12-04T09:00', 'Europe/Istanbul')?.toISOString(),
        '2026-12-04T06:00:00.000Z',
    );
    // Summer and winter time of the same zone.
    assert.equal(
        zonedToUtc('2026-07-01T09:00', 'Europe/Berlin')?.toISOString(),
        '2026-07-01T07:00:00.000Z',
    );
    assert.equal(
        zonedToUtc('2026-12-01T09:00', 'Europe/Berlin')?.toISOString(),
        '2026-12-01T08:00:00.000Z',
    );
    assert.equal(zonedToUtc('', 'Europe/Berlin'), null);
});

test('an instant is shown on the clock of the zone', () => {
    assert.equal(
        utcToZoned('2026-12-04T22:30:00Z', 'Europe/Istanbul'),
        '2026-12-05T01:30',
    );
});

test('the label names the zone and its offset at that time', () => {
    const winter = new Date('2026-12-04T12:00:00Z');
    const summer = new Date('2026-07-04T12:00:00Z');
    assert.equal(
        zoneLabel(winter, 'Europe/Istanbul'),
        'Europe/Istanbul (UTC+03:00)',
    );
    assert.equal(
        zoneLabel(winter, 'America/New_York'),
        'America/New_York (UTC-05:00)',
    );
    assert.equal(
        zoneLabel(summer, 'America/New_York'),
        'America/New_York (UTC-04:00)',
    );
    assert.equal(
        zoneLabel(winter, 'Asia/Kolkata'),
        'Asia/Kolkata (UTC+05:30)',
    );
    assert.equal(zoneLabel(winter, 'Not/AZone'), 'Not/AZone');
});
