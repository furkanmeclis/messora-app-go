import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    defaultPlan,
    earliestTry,
    planInput,
    planIssues,
    planValues,
    upToMinute,
    type ResendPlanValues,
} from './resend-plan.ts';

const TZ = 'Europe/Istanbul';
const earliest = new Date('2026-03-10T09:00:00Z'); // 12:00 in Istanbul
const plan = (v: Partial<ResendPlanValues>): ResendPlanValues => ({
    ...defaultPlan,
    ...v,
});
const kinds = (v: Partial<ResendPlanValues>) =>
    planIssues(plan(v), TZ, earliest).map((i) => `${i.field}:${i.kind}`);

test('a stored plan comes back as it was, in the person’s zone', () => {
    const stored = {
        mode: 'at' as const,
        at: '2026-03-11T06:30:00.000Z',
        attempts: 1,
        until: '2026-03-13T15:00:00.000Z',
    };
    const v = planValues(stored, TZ);
    assert.equal(v.at, '2026-03-11T09:30');
    assert.equal(v.until, '2026-03-13T18:00');
    assert.deepEqual(planInput(v, TZ), stored);
    // A server without plans: what campaigns always did.
    assert.deepEqual(planInput(planValues(undefined, TZ), TZ), {
        mode: 'auto',
        attempts: 2,
    });
});

test('only what the mode uses is sent', () => {
    const v = plan({
        at: '2026-03-11T09:30',
        until: '2026-03-13T18:00',
        hasUntil: true,
    });
    assert.deepEqual(planInput({ ...v, mode: 'off' }, TZ), { mode: 'off' });
    assert.equal('at' in planInput(v, TZ), false);
    assert.equal('until' in planInput({ ...v, hasUntil: false }, TZ), false);
});

test('the first 24 hours cannot be chosen', () => {
    assert.deepEqual(kinds({ mode: 'at' }), ['at:choose']);
    assert.deepEqual(kinds({ mode: 'at', at: '2026-03-10T11:58' }), [
        'at:early',
    ]);
    // The minute it took to save is forgiven, as by the API.
    assert.deepEqual(kinds({ mode: 'at', at: '2026-03-10T11:59' }), []);
    assert.deepEqual(kinds({ mode: 'at', at: '2026-04-10T12:00' }), [
        'at:late',
    ]);
});

test('the last date is after the next try', () => {
    const at = { mode: 'at' as const, at: '2026-03-12T12:00' };
    assert.deepEqual(kinds({ hasUntil: true }), ['until:choose']);
    assert.deepEqual(kinds({ hasUntil: true, until: '2026-03-10T12:00' }), [
        'until:untilEarly',
    ]);
    assert.deepEqual(
        kinds({ ...at, hasUntil: true, until: '2026-03-12T12:00' }),
        ['until:untilEarly'],
    );
    assert.deepEqual(
        kinds({ ...at, hasUntil: true, until: '2026-03-12T12:05' }),
        [],
    );
    assert.deepEqual(kinds({ hasUntil: true, until: '2026-04-11T12:00' }), [
        'until:late',
    ]);
    assert.deepEqual(kinds({ mode: 'off', hasUntil: true }), []);
});

test('the earliest time', () => {
    const now = Date.parse('2026-03-10T09:00:30Z');
    const iso = (d: Date) => d.toISOString();
    assert.equal(
        iso(earliestTry(undefined, null, now)),
        '2026-03-11T09:00:30.000Z',
    );
    assert.equal(
        iso(earliestTry(null, new Date('2026-03-12T09:00:00Z'), now)),
        '2026-03-13T09:00:00.000Z',
    );
    const p = { resends_only: true, retry_ready_at: '2026-03-10T20:00:00Z' };
    assert.equal(iso(earliestTry(p, null, now)), '2026-03-10T20:00:00.000Z');
    // Everybody's day is over already: from now on.
    assert.equal(
        iso(
            earliestTry(
                { ...p, retry_ready_at: '2026-03-09T20:00:00Z' },
                null,
                now,
            ),
        ),
        iso(new Date(now)),
    );
    // Others may still be put off: a day from now.
    assert.equal(
        iso(earliestTry({ ...p, resends_only: false }, null, now)),
        '2026-03-11T09:00:30.000Z',
    );
    assert.equal(
        iso(upToMinute(new Date('2026-03-10T09:00:30Z'))),
        '2026-03-10T09:01:00.000Z',
    );
});
